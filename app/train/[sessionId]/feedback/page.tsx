import { asc, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { computeMetrics } from "@/engine/metrics";
import { analyseSpeech, describeSpeech } from "@/lib/speech";
import { startReplay } from "@/lib/actions";
import { antwortzeit, anzahl, confidenceLabel, dezimal } from "@/lib/labels";
import { jobState, MIN_USER_TURNS } from "@/lib/evaluation-job";
import { newAttempt, replayStage, showAlternative } from "@/lib/replay";
import { ReplayStatus } from "../replay-status";
import { RunEvaluation } from "./client";
import { StartKnopf } from "../../../start-knopf";

export const dynamic = "force-dynamic";

/**
 * Feedback-Ansicht.
 *
 * Zuerst das Coaching, dann eingeklappt die Messwerte: wenig Text vor dem
 * nächsten Versuch. Ein Beispielsatz erscheint erst nach eigenem Replay (E11).
 *
 * Regeln aus Prinzip P8, sichtbar umgesetzt: jede Aussage traegt ein wörtliches
 * Zitat, es gibt genau einen nächsten Schritt pro Fähigkeit, und die
 * Zahlenwerte sind eingeklappt und tragen ihre Datenbasis (Entscheidung E14).
 */
export default async function FeedbackPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const database = db();

  const session = await database.query.userSessions.findFirst({
    where: eq(schema.userSessions.id, sessionId),
  });
  if (!session) notFound();

  const [scenario, turns, findings, skills, evaluation] = await Promise.all([
    database.query.scenarios.findFirst({ where: eq(schema.scenarios.id, session.scenarioId) }),
    database.query.sessionTurns.findMany({
      where: eq(schema.sessionTurns.sessionId, sessionId),
      orderBy: asc(schema.sessionTurns.turnIndex),
    }),
    database.query.evaluations.findMany({ where: eq(schema.evaluations.sessionId, sessionId) }),
    database.query.skills.findMany({ where: inArray(schema.skills.id, session.targetSkillIds) }),
    jobState(sessionId),
  ]);
  if (!scenario) notFound();

  // Ohne Wortlaut endet ein Gespräch nur durch die Aufbewahrungsfrist.
  const expired = turns.length === 0 && session.endedAt !== null;

  const metrics = computeMetrics(
    turns.map((t) => ({ speaker: t.speaker as "user" | "persona", content: t.content })),
  );
  const skillName = (id: string) => skills.find((s) => s.id === id)?.name ?? id;
  const userTurns = metrics.userTurnCount;

  // Oben beim Start stehen alle Fähigkeiten. Wozu hier nichts steht, muss
  // dastehen, sonst sieht Schweigen wie "alles gut" aus (Regel 3).
  const names = (list: typeof skills) => list.map((s) => s.name).join(", ");
  const notScored = skills.filter((s) => !s.mvpScored && !findings.some((f) => f.skillId === s.id));
  const withoutFinding = skills.filter(
    (s) => s.mvpScored && !findings.some((f) => f.skillId === s.id),
  );

  // Gesprochene Beiträge liefern zusätzlich Tempo und Füllwörter. Bei getippten
  // Beiträgen wäre beides bedeutungslos.
  const spokenTurns = turns.filter((t) => t.speaker === "user" && t.modality === "voice");
  const spoken = analyseSpeech(
    spokenTurns.map((t) => t.content).join(" "),
    spokenTurns.reduce((sum, t) => sum + (t.responseTimeMs ?? 0), 0) || null,
  );
  const spokenSummary = spokenTurns.length > 0 ? describeSpeech(spoken) : null;

  const stage = replayStage(session.replayFromTurn, turns, evaluation.status === "done");
  const attempt = newAttempt(session.replayFromTurn, turns);
  // Nach der Aufbewahrungsfrist ist der Wortlaut weg, die Bewertung bleibt.
  // Ohne die Stelle gibt es nichts neu zu spielen.
  const canReplay = (from: number) =>
    turns[from]?.turnIndex === from && turns[from].speaker === "user";
  const withAlternative = showAlternative(session.replayFromTurn, turns, findings);

  return (
    <main>
      <h2>Feedback: {scenario.title}</h2>

      {session.endedBy === "persona_exit" && (
        <div className="notice">
          Die Figur hat das Gespräch selbst beendet. Interesse oder Geduld sind unter die
          Schwelle gefallen.
        </div>
      )}

      {session.endedBy === "limit" && (
        <div className="notice">
          Die Höchstlänge ist erreicht, deshalb war Schluss. So viel Zeit gibt dir ein echtes
          Gespräch selten: Komm beim nächsten Mal früher zum Punkt.
        </div>
      )}

      <ReplayStatus stage={stage} />

      {attempt && session.replayOldText && (
        <div className="card compare">
          <p>
            <span className="muted">Vorher:</span> {session.replayOldText}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Jetzt:</strong> {attempt}
          </p>
        </div>
      )}

      <h2>Bewertung</h2>
      {findings.length === 0 && evaluation.status === "done" ? (
        // Ausgewertet, aber kein Befund hat die Belegpruefung ueberstanden.
        // Das ist ein gueltiger Ausgang und kein Grund, noch einmal zu zahlen:
        // deshalb hier bewusst kein Knopf, der einen zweiten Lauf startet.
        <div className="card">
          <p>
            Ausgewertet, aber es ist kein Befund übrig geblieben, der sich mit einem
            wörtlichen Zitat aus deinen Beiträgen belegen lässt.
          </p>
          <p className="muted">
            Das passiert bei sehr kurzen Gesprächen. Führe eines mit mehr eigenen Beiträgen,
            dann gibt es etwas zu belegen. Die gemessenen Werte unten stehen unabhängig davon.
          </p>
        </div>
      ) : findings.length === 0 && userTurns < MIN_USER_TURNS && evaluation.status !== "running" ? (
        <div className="card">
          <p>
            {expired
              ? "Nicht ausgewertet. Ohne Wortlaut geht das nicht mehr."
              : `Zu wenige eigene Beiträge für eine Bewertung. Ab ${MIN_USER_TURNS} geht es, besser sind deutlich mehr.`}
          </p>
          <a className="button" href={session.endedAt ? "/train" : `/train/${sessionId}`}>
            {session.endedAt ? "Neues Gespräch wählen" : "Gespräch fortsetzen"}
          </a>
        </div>
      ) : findings.length === 0 ? (
        <div className="card">
          {evaluation.status === "running" ? null : <p>Noch nicht ausgewertet.</p>}
          <RunEvaluation
            sessionId={sessionId}
            initialStatus={evaluation.status}
            initialError={evaluation.error}
          />
          {!session.endedAt && evaluation.status !== "running" && (
            <p style={{ margin: "8px 0 0" }}>
              <a className="tap" href={`/train/${sessionId}`}>
                Zurück zum Gespräch
              </a>
            </p>
          )}
        </div>
      ) : (
        findings.map((f) => (
          <div className="card" key={f.id}>
            <h3>{skillName(f.skillId)}</h3>
            <p>{f.observation}</p>
            <div className="quote">„{f.quote}“</div>
            <p>
              <strong>Nächster Schritt:</strong> {f.nextStep}
            </p>

            {withAlternative && f.alternative && (
              <p className="alternative">
                <strong>So könntest du es sagen:</strong> „{f.alternative}“
              </p>
            )}

            {f.replayFromTurn !== null && canReplay(f.replayFromTurn) && (
              <form action={startReplay}>
                <p className="muted replay-hint">
                  Replay ersetzt die aktuelle Bewertung dieses Gesprächs. Alles ab Beitrag{" "}
                  {f.replayFromTurn} wird verworfen.
                </p>
                <input type="hidden" name="sessionId" value={sessionId} />
                <input type="hidden" name="fromTurn" value={f.replayFromTurn} />
                <StartKnopf className="secondary">
                  Ab Beitrag {f.replayFromTurn} neu spielen
                </StartKnopf>
              </form>
            )}

            <details className="scores">
              <summary>Zahlenwert anzeigen</summary>
              <p className="muted">
                {f.score !== null ? `${dezimal(f.score)} von 10` : "kein Wert"} · Sicherheit:{" "}
                {confidenceLabel(f.confidence)} · Basis: dieses eine Gespräch
                {userTurns > 0 && ` mit ${anzahl(userTurns, "eigenen Beitrag", "eigenen Beiträgen")}`},
                {userTurns < 8 ? " wenig belastbar." : " eingeschränkt belastbar."}
              </p>
            </details>
          </div>
        ))
      )}

      {findings.length > 0 && withoutFinding.length > 0 && (
        <p className="muted">
          Ohne belegten Befund: {names(withoutFinding)}. Das ist weder Lob noch Kritik.
        </p>
      )}
      {evaluation.status === "done" && notScored.length > 0 && (
        <p className="muted">
          Geübt, aber nicht bewertet: {names(notScored)}. Dafür gibt es noch kein Kriterium.
        </p>
      )}

      {turns.length > 0 && <details className="card measured">
        <summary>Gemessene Werte</summary>
        <p className="muted">
          Diese Werte sind gerechnet, nicht geschätzt. Sie stammen aus dem Transkript. Die
          Anschlussfragen sind eine Untergrenze: gezählt wird, wer ein Wort aus der
          vorherigen Antwort aufgreift. Sinngemäßes Anknüpfen ohne Wortwiederholung fällt
          durch.
        </p>
        <ul>
          <li>
            Anschlussfragen, ohne die Eröffnung:{" "}
            {metrics.followUp.ratio === null
              ? metrics.followUp.openingQuestions > 0
                ? "danach keine Frage gestellt"
                : "keine Frage gestellt"
              : `${metrics.followUp.followUpQuestions} von ${metrics.followUp.totalQuestions}`}
          </li>
          <li>
            Boomerasking, also fragen und dann ohne Bezug zur Antwort von dir erzählen:{" "}
            {metrics.boomerasking.length === 0
              ? "nicht erkannt"
              : `${metrics.boomerasking.length} mal`}
          </li>
          <li>
            Redeanteil:{" "}
            {metrics.talkShare.share === null
              ? "kein Gespräch"
              : `${Math.round(metrics.talkShare.share * 100)} Prozent`}
          </li>
          <li>
            Beiträge über dich selbst:{" "}
            {metrics.selfDisclosureRate === null
              ? "keine"
              : `${Math.round(metrics.selfDisclosureRate * 100)} Prozent deiner Beiträge`}
          </li>
        </ul>
        {spokenSummary && (
          <p>
            <strong>Gesprochen:</strong> {spokenSummary}{" "}
            <span className="muted">
              Für gutes Sprechtempo gibt es keinen belegten Richtwert, deshalb steht hier
              keiner. Genannt wird nur, was auffällt.
            </span>
          </p>
        )}
        {userTurns < 4 && (
          <p className="muted">
            Nur {anzahl(userTurns, "eigener Beitrag", "eigene Beiträge")}. Für belastbare Aussagen ist das wenig.
          </p>
        )}
      </details>}

      <h2>Transkript</h2>
      {turns.length === 0 && (
        <p className="empty">
          {expired
            ? `Der Wortlaut wurde nach der Aufbewahrungsfrist gelöscht.${findings.length > 0 ? " Die Bewertung bleibt." : ""}`
            : "Hier wurde noch nichts gesagt."}
        </p>
      )}
      <div className="chat">
        {turns.map((t) => (
          <div className={`bubble ${t.speaker}`} key={t.id}>
            <span className="idx">
              [{t.turnIndex}]
              {t.responseTimeMs ? ` · ${antwortzeit(Math.round(t.responseTimeMs / 1000))}` : ""}
              {t.modality === "voice" ? " · gesprochen" : ""}
            </span>
            <span className="sr-only">{t.speaker === "user" ? "Du: " : "Gegenüber: "}</span>
            {t.content}
          </div>
        ))}
      </div>

      <p style={{ marginTop: 24 }}>
        <a className="button" href="/missions">
          Jetzt eine Mission für die echte Welt
        </a>
      </p>
    </main>
  );
}
