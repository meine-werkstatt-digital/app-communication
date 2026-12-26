/**
 * Die Bewertung als Auftrag statt als Wartezeit.
 *
 * Der Stand steht in der Datenbank, und die Seite fragt ihn ab (E40). So
 * übersteht das Ergebnis ein Neuladen, und ein Fehler steht als Satz da.
 *
 * Bewusst keine Warteschlange und kein zusaetzlicher Dienst. Ein Nutzer, ein
 * Auftrag zur Zeit, eine Tabelle.
 */
import { DrizzleQueryError, and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { ZodError } from "zod";
import { db, schema } from "@/db";
import { zeileWenn } from "@/db/bedingt";
import { nochmal } from "@/db/nochmal";
import { evaluateSession, evaluationContext } from "@/engine/evaluation";
import { replyPending } from "@/lib/conversation-limits";
import { id as newId } from "@/lib/id";
import { kontingentHinweis, zaehleAnfrage } from "@/lib/kontingent";
import { istRatenlimit } from "@/lib/ratenlimit";

/**
 * Ab wann ein laufender Auftrag als abgebrochen gilt.
 *
 * Länger als EVALUATION_TIMEOUT_MS läuft keiner. Steht einer danach noch auf
 * "running", wurde er unterwegs beendet, etwa durch ein Update der App
 * (E80). Dann muss die Seite das sagen duerfen, statt ewig zu drehen.
 */
export const STALE_AFTER_MS = 3 * 60 * 1000;

export type JobState = {
  status: "none" | "running" | "done" | "failed";
  error: string | null;
  count: number | null;
};

/** Mindestzahl eigener Beitraege, unter der eine Bewertung nichts aussagt. */
export const MIN_USER_TURNS = 2;

/** Entscheidet aus Zeilenstand und Uhrzeit, was der Nutzer zu sehen bekommt. */
export function interpretJob(
  job: { status: string; error: string | null; findingCount: number | null; startedAt: Date } | null,
  hasFindings: boolean,
  now: Date = new Date(),
): JobState {
  // Ergebnisse schlagen den Auftragsstand. Liegt eine Bewertung vor, ist die
  // Frage beantwortet, egal was in der Auftragszeile steht.
  if (hasFindings) return { status: "done", error: null, count: job?.findingCount ?? null };
  if (!job) return { status: "none", error: null, count: null };

  if (job.status === "running" && now.getTime() - job.startedAt.getTime() > STALE_AFTER_MS) {
    return {
      status: "failed",
      error:
        "Die Bewertung wurde unterwegs abgebrochen, vermutlich weil die Seite geschlossen wurde. " +
        "Noch einmal starten und die Seite offen lassen.",
      count: null,
    };
  }

  if (job.status === "done") {
    // Fertig, aber ohne Befunde. Das ist ein gueltiger Ausgang: das Modell hat
    // keinen belegbaren Befund gefunden, oder alle Belege sind durchgefallen.
    return { status: "done", error: null, count: job.findingCount ?? 0 };
  }

  return {
    status: job.status === "failed" ? "failed" : "running",
    error: job.error,
    count: null,
  };
}

/** Alles, wovon der Stand eines Gesprächs abhängt, in einem Zug gelesen. */
export async function readSession(sessionId: string) {
  const database = db();
  const [sessions, turns, evaluations, jobs] = await database.batch([
    database.select().from(schema.userSessions).where(eq(schema.userSessions.id, sessionId)),
    database
      .select()
      .from(schema.sessionTurns)
      .where(eq(schema.sessionTurns.sessionId, sessionId))
      .orderBy(asc(schema.sessionTurns.turnIndex)),
    database
      .select({ id: schema.evaluations.id })
      .from(schema.evaluations)
      .where(eq(schema.evaluations.sessionId, sessionId)),
    database
      .select()
      .from(schema.evaluationJobs)
      .where(eq(schema.evaluationJobs.sessionId, sessionId))
      .orderBy(desc(schema.evaluationJobs.startedAt))
      .limit(1),
  ]);
  const lastJob = jobs[0] ?? null;
  const hasFindings = evaluations.length > 0;
  return {
    session: sessions[0] ?? null,
    turns,
    hasFindings,
    lastJob,
    job: interpretJob(lastJob, hasFindings),
  };
}

/** Der aktuelle Stand fuer eine Session. */
export async function jobState(sessionId: string): Promise<JobState> {
  const database = db();
  const [jobs, findings] = await database.batch([
    database
      .select()
      .from(schema.evaluationJobs)
      .where(eq(schema.evaluationJobs.sessionId, sessionId))
      .orderBy(desc(schema.evaluationJobs.startedAt))
      .limit(1),
    database
      .select({ id: schema.evaluations.id })
      .from(schema.evaluations)
      .where(eq(schema.evaluations.sessionId, sessionId))
      .limit(1),
  ]);
  return interpretJob(jobs[0] ?? null, findings.length > 0);
}

const latestJobId = (sessionId: string) =>
  sql`(select ${schema.evaluationJobs.id} from ${schema.evaluationJobs}
    where ${schema.evaluationJobs.sessionId} = ${sessionId}
    order by ${schema.evaluationJobs.startedAt} desc limit 1)`;

/** Seit dem Lesen ist kein Beitrag dazugekommen oder weggefallen. */
export const turnCountIs = (sessionId: string, count: number) =>
  sql`(select count(*) from ${schema.sessionTurns}
    where ${schema.sessionTurns.sessionId} = ${sessionId}) = ${count}`;

/** Seit dem Lesen ist kein neuer Auftrag dazugekommen oder weggefallen. */
export const latestJobIs = (sessionId: string, jobId: string | null) =>
  sql`${latestJobId(sessionId)} is ${jobId}`;

export type StartResult =
  | { ok: true; jobId: string; alreadyRunning: boolean }
  | { ok: false; status: number; error: string };

/**
 * Nimmt den Auftrag an. Prueft alles, was sofort pruefbar ist, damit ein
 * aussichtsloser Auftrag gar nicht erst startet.
 */
export async function startEvaluation(sessionId: string): Promise<StartResult> {
  // Kommt zwischen Lesen und Schreiben etwas dazwischen, noch einmal lesen.
  for (let versuch = 0; versuch < 3; versuch++) {
    const { session, turns, hasFindings, lastJob, job } = await readSession(sessionId);
    if (!session) return { ok: false, status: 404, error: "Session unbekannt." };
    if (hasFindings) return { ok: false, status: 409, error: "Bereits ausgewertet." };
    if (turns.filter((t) => t.speaker === "user").length < MIN_USER_TURNS) {
      return {
        ok: false,
        status: 400,
        error: "Zu wenige Beiträge für eine Bewertung. Führe das Gespräch weiter.",
      };
    }
    // Sonst fehlt in der Bewertung die letzte Antwort der Figur.
    if (replyPending(turns)) {
      return {
        ok: false,
        status: 423,
        error: "Die Figur antwortet noch. Gleich noch einmal auswerten.",
      };
    }
    if (job.status === "running" && lastJob) {
      return { ok: true, jobId: lastJob.id, alreadyRunning: true };
    }
    const schluss = await kontingentHinweis();
    if (schluss) return { ok: false, status: 429, error: schluss };

    const jobId = newId("job");
    const database = db();
    const [created] = await database.batch([
      database
        .insert(schema.evaluationJobs)
        .select(
          zeileWenn(
            schema.evaluationJobs,
            { id: jobId, sessionId, status: "running", attempt: (lastJob?.attempt ?? 0) + 1 },
            sql`${turnCountIs(sessionId, turns.length)} and ${latestJobIs(sessionId, lastJob?.id ?? null)}`,
          ),
        )
        .returning({ id: schema.evaluationJobs.id }),
      zaehleAnfrage(
        database,
        sql`exists (select 1 from ${schema.evaluationJobs} where ${schema.evaluationJobs.id} = ${jobId})`,
      ),
    ]);
    if (created.length) return { ok: true, jobId, alreadyRunning: false };
  }
  return { ok: false, status: 423, error: "Das Gespräch ändert sich gerade. Gleich noch einmal auswerten." };
}

/**
 * Fuehrt den Auftrag aus. Laeuft nach der Antwort an den Browser, nicht davor.
 * Wirft nicht: jeder Ausgang landet in der Auftragszeile, sonst dreht die Seite
 * ewig.
 */
export async function runEvaluation(sessionId: string, jobId: string): Promise<void> {
  const database = db();
  try {
    const session = await database.query.userSessions.findFirst({
      where: eq(schema.userSessions.id, sessionId),
    });
    if (!session) throw new Error("Session unbekannt.");

    const [scenario, persona, turns, targetSkills, criteria] = await Promise.all([
      database.query.scenarios.findFirst({ where: eq(schema.scenarios.id, session.scenarioId) }),
      database.query.personas.findFirst({ where: eq(schema.personas.id, session.personaId) }),
      database.query.sessionTurns.findMany({
        where: eq(schema.sessionTurns.sessionId, sessionId),
        orderBy: asc(schema.sessionTurns.turnIndex),
      }),
      database.query.skills.findMany({ where: inArray(schema.skills.id, session.targetSkillIds) }),
      database.query.evaluationCriteria.findMany({
        where: inArray(schema.evaluationCriteria.skillId, session.targetSkillIds),
      }),
    ]);
    if (!scenario) throw new Error("Szenario fehlt.");

    const { findings, usage, calls } = await evaluateSession(
      evaluationContext(
        scenario,
        persona?.trainingNote ?? null,
        targetSkills,
        criteria,
        session.endedBy === "persona_exit",
      ),
      turns.map((t) => ({ speaker: t.speaker as "user" | "persona", content: t.content })),
    );

    // Alles oder nichts. Der erste Schritt schließt den Auftrag nur ab, wenn er
    // noch der neueste ist: Galt er als abgebrochen und wurde neu gestartet,
    // stünden sonst alle Befunde doppelt da. Ist das Gespräch inzwischen gelöscht
    // oder neu gespielt, ist auch der Auftrag weg. Alle weiteren Schritte hängen
    // am ersten, damit nichts Gelöschtes zurückkommt (E59, E79).
    const now = new Date();
    const angenommen = sql`exists (select 1 from ${schema.evaluationJobs}
      where ${schema.evaluationJobs.id} = ${jobId} and ${schema.evaluationJobs.status} = 'done')`;
    const rows = findings.map((f) => ({ id: newId("evl"), f }));
    const [kept] = await nochmal(() => database.batch([
      database
        .update(schema.evaluationJobs)
        .set({
          status: "done",
          findingCount: findings.length,
          inputTokens: usage.input,
          outputTokens: usage.output,
          finishedAt: now,
        })
        .where(and(eq(schema.evaluationJobs.id, jobId), latestJobIs(sessionId, jobId)))
        .returning({ id: schema.evaluationJobs.id }),
      ...rows.map(({ id, f }) =>
        database
          .insert(schema.evaluations)
          .select(
            zeileWenn(
              schema.evaluations,
              {
                id,
                sessionId,
                skillId: f.skill_id,
                principleId: f.principle_id,
                observation: f.observation,
                quote: f.quote,
                nextStep: f.next_step,
                alternative: f.alternative?.trim() || null,
                source: "model_judgment",
                confidence: f.confidence,
                score: f.score,
                replayFromTurn: f.replay_from_turn,
                createdAt: now,
              },
              angenommen,
            ),
          )
          // Beim zweiten Versuch steht er vielleicht schon da.
          .onConflictDoNothing({ target: schema.evaluations.id }),
      ),
      database
        .update(schema.userSessions)
        .set({ endedAt: now, endedBy: "user" })
        .where(
          and(eq(schema.userSessions.id, sessionId), isNull(schema.userSessions.endedAt), angenommen),
        ),
    ]));
    if (!kept.length) return;

    if (process.env.LOG_TOKENS) {
      console.log(
        `[tokens] bewertung ${jobId}: ${calls} Aufruf(e), ein=${usage.input ?? "?"} aus=${usage.output ?? "?"}`,
      );
    }
  } catch (error) {
    await database
      .update(schema.evaluationJobs)
      .set({
        status: "failed",
        error: userMessage(error),
        finishedAt: new Date(),
      })
      .where(eq(schema.evaluationJobs.id, jobId))
      .catch(() => {});
    // Bewusst nicht weiterwerfen: der Aufrufer ist die Antwort, die schon raus ist.
    console.error(`[bewertung] Auftrag ${jobId} gescheitert:`, error);
  }
}

/**
 * Uebersetzt einen Fehler in einen Satz, mit dem der Nutzer etwas anfangen kann.
 * Der Stacktrace bleibt im Log.
 */
export function userMessage(error: unknown, was: "bewertung" | "antwort" = "bewertung"): string {
  const raw = error instanceof Error ? error.message : String(error);
  // Als Erstes: die Meldung enthält die ganze Abfrage samt Werten, also auch den
  // verdeckten Zustand der Figur und den Wortlaut des Gesprächs (E63).
  // Ein batch reicht den Fehler von D1 dagegen unverpackt durch.
  if (error instanceof DrizzleQueryError || /^Failed query|D1_ERROR|SQLITE_/.test(raw)) {
    return "Die Datenbank hat nicht mitgespielt, es wurde nichts gespeichert. Gleich noch einmal versuchen.";
  }
  if (error instanceof SyntaxError || error instanceof ZodError) {
    return "Das Modell hat die Bewertung unvollständig geliefert. Noch einmal auswerten.";
  }
  if (/abort|timeout|timed out/i.test(raw)) {
    return "Der AI-Anbieter antwortet nicht. Gleich noch einmal versuchen.";
  }
  if (/API[-_ ]?[Kk]ey|GEMINI_API_KEY|ANTHROPIC_API_KEY/.test(raw)) {
    return "Der API-Key fehlt oder wird abgelehnt. Konfiguration prüfen, dann erneut.";
  }
  if (istRatenlimit(raw)) {
    return "Das Kontingent beim Anbieter ist erschöpft. Später erneut versuchen.";
  }
  if (/\b50[0234]\b|UNAVAILABLE|overloaded/i.test(raw)) {
    return "Der AI-Anbieter ist gerade überlastet oder gestört. In ein paar Minuten noch einmal versuchen.";
  }
  if (/fetch failed|ECONN|ENOTFOUND|ETIMEDOUT|terminated|socket/i.test(raw)) {
    return "Der AI-Anbieter ist gerade nicht erreichbar. Gleich noch einmal versuchen.";
  }
  if (/zurückgehalten|zurueckgehalten|SAFETY|PROHIBITED/i.test(raw)) {
    return was === "antwort"
      ? "Das Modell hat die Antwort zurückgehalten. Formuliere den Beitrag anders."
      : "Das Modell hat die Bewertung zurückgehalten. Dieses Gespräch lässt sich nicht bewerten.";
  }
  if (/not found|is not available|unbekannte Modelle/i.test(raw)) {
    return "Das eingestellte Modell gibt es beim Anbieter nicht mehr. npm run check sagt, welche es gibt.";
  }
  return `${was === "antwort" ? "Die Antwort der Figur" : "Die Bewertung"} ist gescheitert: ${scrub(raw)}`;
}

/**
 * Entfernt aus einer unbekannten Fehlermeldung, was nicht in den Browser
 * gehoert.
 *
 * Der Rest wird durchgereicht, nicht verschluckt: eine verschluckte Meldung
 * kostet bei der Fehlersuche mehr, als sie einbringt. Der vollstaendige Fehler
 * steht ohnehin im Serverlog.
 *
 * Entfernt werden Verbindungszeichenfolgen, Adressen mit Zugangsdaten und
 * alles, was nach einem Schluessel aussieht.
 */
export function scrub(text: string): string {
  return text
    .replace(/[a-z+]+:\/\/[^\s]*@[^\s]*/gi, "[Verbindung]")
    .replace(/\b(postgres|postgresql|mysql|redis|mongodb):\/\/\S+/gi, "[Verbindung]")
    .replace(/\bhttps?:\/\/\S*[?&](key|token|secret|api[_-]?key)=\S+/gi, "[Adresse]")
    .replace(/\b(AIza[\w-]{10,}|sk-[\w-]{10,}|sk-ant-[\w-]{10,})\b/g, "[Schlüssel]")
    .slice(0, 500);
}
