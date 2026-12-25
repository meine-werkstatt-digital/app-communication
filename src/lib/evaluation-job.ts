/**
 * Die Bewertung als Auftrag statt als Wartezeit.
 *
 * Vorher hat der Browser die Anfrage offen gehalten, bis das Modell fertig war.
 * Zwei Probleme daran: auf dem Handy sieht eine Seite, die zwei Minuten nichts
 * tut, kaputt aus, und die noetige Funktionslaufzeit von 300 Sekunden gibt es
 * nur in groesseren Hosting-Tarifen. Beides faellt weg, wenn der Stand in der
 * Datenbank steht und die Seite ihn abfragt (E40).
 *
 * Bewusst keine Warteschlange und kein zusaetzlicher Dienst. Ein Nutzer, ein
 * Auftrag zur Zeit, eine Tabelle.
 */
import { DrizzleQueryError, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { ZodError } from "zod";
import { db, schema } from "@/db";
import { evaluateSession } from "@/engine/evaluation";
import { replyPending } from "@/lib/conversation-limits";
import { id as newId } from "@/lib/id";
import { progressFromEvaluations } from "@/lib/progress";
import { withSessionLock, type Session, type Tx } from "@/lib/session-lock";

/**
 * Ab wann ein laufender Auftrag als abgebrochen gilt.
 *
 * Kein Auftrag laeuft so lange. Steht einer trotzdem noch auf "running", ist
 * der Prozess dazwischen gestorben, typischerweise weil die Funktionslaufzeit
 * abgelaufen ist. Dann muss die Seite das sagen duerfen, statt ewig zu drehen.
 */
export const STALE_AFTER_MS = 10 * 60 * 1000;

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
        "Die Bewertung wurde unterwegs abgebrochen, vermutlich durch ein Zeitlimit des Hosts. " +
        "Noch einmal starten.",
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

/** Der aktuelle Stand fuer eine Session. */
export async function jobState(
  sessionId: string,
  database: Tx | ReturnType<typeof db> = db(),
): Promise<JobState> {
  const [jobs, findings] = await Promise.all([
    database
      .select()
      .from(schema.evaluationJobs)
      .where(eq(schema.evaluationJobs.sessionId, sessionId))
      .orderBy(desc(schema.evaluationJobs.startedAt))
      .limit(1),
    database.query.evaluations.findMany({ where: eq(schema.evaluations.sessionId, sessionId) }),
  ]);
  return interpretJob(jobs[0] ?? null, findings.length > 0, new Date());
}

export type StartResult =
  | { ok: true; jobId: string; alreadyRunning: boolean }
  | { ok: false; status: number; error: string };

/**
 * Nimmt den Auftrag an. Prueft alles, was sofort pruefbar ist, damit ein
 * aussichtsloser Auftrag gar nicht erst startet.
 */
export function startEvaluation(sessionId: string): Promise<StartResult> {
  return withSessionLock(sessionId, (tx, session) => checkAndStart(tx, session, sessionId));
}

async function checkAndStart(
  database: Tx,
  session: Session | null,
  sessionId: string,
): Promise<StartResult> {
  if (!session) return { ok: false, status: 404, error: "Session unbekannt." };

  const existing = await database.query.evaluations.findMany({
    where: eq(schema.evaluations.sessionId, sessionId),
  });
  if (existing.length) return { ok: false, status: 409, error: "Bereits ausgewertet." };

  const turns = await database.query.sessionTurns.findMany({
    where: eq(schema.sessionTurns.sessionId, sessionId),
  });
  if (turns.filter((t) => t.speaker === "user").length < MIN_USER_TURNS) {
    return {
      ok: false,
      status: 400,
      error: "Zu wenige Beiträge für eine Bewertung. Führe das Gespräch weiter.",
    };
  }

  // Sonst fehlt in der Bewertung die letzte Antwort der Figur.
  if (replyPending(turns)) {
    return { ok: false, status: 423, error: "Die Figur antwortet noch. Gleich noch einmal auswerten." };
  }

  const jobs = await database
    .select()
    .from(schema.evaluationJobs)
    .where(eq(schema.evaluationJobs.sessionId, sessionId))
    .orderBy(desc(schema.evaluationJobs.startedAt))
    .limit(1);
  const last = jobs[0] ?? null;

  const state = interpretJob(last, false, new Date());
  if (state.status === "running" && last) {
    return { ok: true, jobId: last.id, alreadyRunning: true };
  }

  const jobId = newId("job");
  await database.insert(schema.evaluationJobs).values({
    id: jobId,
    sessionId,
    status: "running",
    attempt: (last?.attempt ?? 0) + 1,
  });

  return { ok: true, jobId, alreadyRunning: false };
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

    const [scenario, turns, targetSkills, criteria] = await Promise.all([
      database.query.scenarios.findFirst({ where: eq(schema.scenarios.id, session.scenarioId) }),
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
      {
        scenarioGoal: scenario.goal,
        scenarioSituation: scenario.situation,
        scenarioNote: scenario.trainingNote,
        isWinnable: scenario.isWinnable,
        world: scenario.world,
        targetSkills: targetSkills.map((s) => ({
          id: s.id,
          name: s.name,
          description: s.description,
          commonMistakes: s.commonMistakes ?? [],
          principleIds: s.principleIds ?? [],
        })),
        criteria: criteria.map((c) => ({
          skillId: c.skillId,
          principleId: c.principleId,
          question: c.question,
          positiveExample: c.positiveExample,
          negativeExample: c.negativeExample,
          note: c.note,
        })),
        personaEnded: session.endedBy === "persona_exit",
      },
      turns.map((t) => ({ speaker: t.speaker as "user" | "persona", content: t.content })),
    );

    const kept = await withSessionLock(sessionId, async (tx, current) => {
      // Inzwischen gelöscht: dann darf nichts davon zurückkommen (E59).
      // Galt er als abgebrochen und wurde neu gestartet, zählt nur der neueste
      // Auftrag, sonst stünden alle Befunde doppelt da.
      const job = await tx.query.evaluationJobs.findFirst({
        where: eq(schema.evaluationJobs.sessionId, sessionId),
        orderBy: desc(schema.evaluationJobs.startedAt),
      });
      if (!current || job?.id !== jobId) return false;

      if (findings.length) {
        await tx.insert(schema.evaluations).values(
          findings.map((f) => ({
            id: newId("evl"),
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
          })),
        );
      }

      await rebuildSkillProgress(tx);

      if (!current.endedAt) {
        await tx
          .update(schema.userSessions)
          .set({ endedAt: new Date(), endedBy: "user" })
          .where(eq(schema.userSessions.id, sessionId));
      }

      await tx
        .update(schema.evaluationJobs)
        .set({
          status: "done",
          findingCount: findings.length,
          inputTokens: usage.input,
          outputTokens: usage.output,
          finishedAt: new Date(),
        })
        .where(eq(schema.evaluationJobs.id, jobId));
      return true;
    });
    if (!kept) return;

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
  if (error instanceof DrizzleQueryError || raw.startsWith("Failed query")) {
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
  if (/quota|rate.?limit|429|RESOURCE_EXHAUSTED/i.test(raw)) {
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
 * alles, was nach einem Schluessel aussieht. Postgres haengt bei einem
 * Verbindungsfehler gern den ganzen Host an.
 */
export function scrub(text: string): string {
  return text
    .replace(/[a-z+]+:\/\/[^\s]*@[^\s]*/gi, "[Verbindung]")
    .replace(/\b(postgres|postgresql|mysql|redis|mongodb):\/\/\S+/gi, "[Verbindung]")
    .replace(/\bhttps?:\/\/\S*[?&](key|token|secret|api[_-]?key)=\S+/gi, "[Adresse]")
    .replace(/\b(AIza[\w-]{10,}|sk-[\w-]{10,}|sk-ant-[\w-]{10,})\b/g, "[Schlüssel]")
    .slice(0, 500);
}

/**
 * Berechnet den Fortschritt aller Fähigkeiten neu. Aufzurufen, wann immer
 * Bewertungen dazukommen oder verworfen werden, in derselben Transaktion.
 */
export async function rebuildSkillProgress(tx: Tx): Promise<void> {
  // Werden zwei Gespräche gleichzeitig fertig, sähe jede Transaktion nur die
  // eigene Bewertung und beide schrieben ihren Stand. Deshalb nacheinander.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('skill_progress'))`);
  const findings = await tx.select().from(schema.evaluations);
  const rows = progressFromEvaluations(findings);
  await tx.delete(schema.skillProgress);
  if (rows.length) {
    await tx.insert(schema.skillProgress).values(rows.map((r) => ({ id: newId("prg"), ...r })));
  }
}
