import { asc, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import type { Beitrag } from "@/engine/dialog";
import { startReplay, startSession } from "@/lib/actions";
import { confidenceLabel, dezimal } from "@/lib/labels";
import { newAttempt, replayStage } from "@/lib/replay";
import { ladeGespraech } from "@/lib/training";
import { StartKnopf } from "../../../start-knopf";
import { EntwurfWeg } from "../entwurf-weg";
import { ReplayStatus } from "../replay-status";
import { Beitraege } from "../verlauf";

export const dynamic = "force-dynamic";
export const metadata = { title: "Feedback" };

/**
 * Feedback-Ansicht.
 *
 * Regeln aus Prinzip P8, sichtbar umgesetzt: jede Aussage trägt ein wörtliches
 * Zitat, es gibt genau einen nächsten Schritt pro Fähigkeit, und die Zahlenwerte
 * sind eingeklappt und tragen ihre Datenbasis (E14).
 *
 * Gespräche von vor E89 stehen hier mit ihrer alten Bewertung, nur zum Nachlesen.
 */
export default async function FeedbackPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const gespraech = await ladeGespraech(sessionId);
  if (!gespraech) notFound();
  const { session, scenario, turns, evaluations: findings, steps } = gespraech;

  const [skills, rueckfragen] = await db().batch([
    db().select().from(schema.skills).where(inArray(schema.skills.id, session.targetSkillIds)),
    db()
      .select()
      .from(schema.rueckfragen)
      .where(eq(schema.rueckfragen.sessionId, sessionId))
      .orderBy(asc(schema.rueckfragen.createdAt)),
  ]);

  const beendet = session.endedAt !== null;
  // Ohne Wortlaut endet ein Gespräch nur durch die Aufbewahrungsfrist.
  const expired = turns.length === 0 && beendet;
  const skillName = (id: string) => skills.find((s) => s.id === id)?.name ?? id;

  // Oben beim Start stehen alle Fähigkeiten. Wozu hier nichts steht, muss
  // dastehen, sonst sieht Schweigen wie "alles gut" aus (Regel 3).
  const names = (list: typeof skills) => list.map((s) => s.name).join(", ");
  const offen = skills.filter((s) => !findings.some((f) => f.skillId === s.id));
  const withoutFinding = offen.filter((s) => s.mvpScored);
  const notScored = offen.filter((s) => !s.mvpScored);

  const attempt = newAttempt(session.replayFromTurn, turns);
  // Neu spielen geht nur, solange es den Dialog so noch gibt.
  const canReplay = (from: number) => steps !== null && Boolean(turns[from]?.optionId);
  const effekt = (id: string) =>
    Object.values(steps ?? {})
      .flatMap((s) => s.options)
      .find((o) => o.id === id)?.effect;

  return (
    <main>
      <h2>Feedback: {scenario.title}</h2>
      {beendet && <EntwurfWeg sessionId={sessionId} />}

      {session.endedBy === "persona_exit" && (
        <div className="notice">
          Die Figur hat das Gespräch selbst beendet. Interesse oder Geduld waren aufgebraucht.
        </div>
      )}

      <ReplayStatus stage={replayStage(session.replayFromTurn, turns, beendet)} />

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

      <h2>Auswertung</h2>
      {findings.length === 0 && (
        <div className="card">
          <p>
            {!beendet && steps
              ? "Das Gespräch läuft noch. Das Feedback steht hier, sobald es zu Ende ist."
              : expired
                ? "Nicht ausgewertet. Ohne Wortlaut geht das nicht mehr."
                : steps
                  ? "Das Gespräch war zu Ende, bevor eine bewertete Fähigkeit dran war."
                  : "Nicht ausgewertet. Freie Gespräche mit der KI gibt es nicht mehr."}
          </p>
          {!beendet && steps ? (
            <a className="button" href={`/train/${sessionId}`}>
              Gespräch fortsetzen
            </a>
          ) : (
            <form action={startSession}>
              <input type="hidden" name="scenarioId" value={scenario.id} />
              <StartKnopf>Neu starten</StartKnopf>
            </form>
          )}
        </div>
      )}
      {findings.map((f) => (
        <div className="card" key={f.id}>
          <h3>{skillName(f.skillId)}</h3>
          <div className="quote">„{f.quote}“</div>
          <p>{f.observation}</p>
          {f.alternative && (
            <p className="alternative">
              <strong>Stärker an dieser Stelle:</strong> „{f.alternative}“
            </p>
          )}
          <p>
            <strong>Nächster Schritt:</strong> {f.nextStep}
          </p>

          {f.replayFromTurn !== null && canReplay(f.replayFromTurn) && (
            <form action={startReplay}>
              <p className="muted replay-hint">
                Ersetzt die Auswertung dieses Gesprächs. Alles ab dieser Antwort spielst du neu.
              </p>
              <input type="hidden" name="sessionId" value={sessionId} />
              <input type="hidden" name="fromTurn" value={f.replayFromTurn} />
              <StartKnopf
                className="secondary"
                label={`Diese Stelle neu spielen: ${skillName(f.skillId)}`}
                haengt="Lade die Seite neu. Steht dort „Gespräch fortsetzen“, geht es damit weiter."
              >
                Diese Stelle neu spielen
              </StartKnopf>
            </form>
          )}

          <details className="scores">
            <summary>Zahlenwert anzeigen</summary>
            <p className="muted">
              {f.score !== null ? `${dezimal(f.score)} von 10` : "kein Wert"} · Sicherheit:{" "}
              {confidenceLabel(f.confidence)} · Basis: dieses eine Gespräch,{" "}
              {f.source === "kuratiert"
                ? "gerechnet aus deinen gewählten Antworten, ohne KI. Wenig belastbar."
                : "eingeschätzt von einem Modell. Wenig belastbar."}
            </p>
          </details>
        </div>
      ))}

      {findings.length > 0 && withoutFinding.length > 0 && (
        <p className="muted">
          Keine passende Stelle gab es für: {names(withoutFinding)}. Das ist weder Lob noch Kritik.
        </p>
      )}
      {findings.length > 0 && notScored.length > 0 && (
        <p className="muted">
          Geübt, aber nicht bewertet: {names(notScored)}. Dafür gibt es noch kein Kriterium.
        </p>
      )}

      {rueckfragen.length > 0 && (
        <details className="card basis">
          <summary>Deine Rückfragen an die KI</summary>
          {rueckfragen.map((r) => (
            <div key={r.id} className="gefragt">
              <p>
                <strong>{r.question}</strong>
              </p>
              <p className="ki-antwort">{r.answer}</p>
            </div>
          ))}
        </details>
      )}

      <h2>Gesprächsverlauf</h2>
      {turns.length === 0 ? (
        <p className="empty">
          {expired
            ? `Der Wortlaut wurde nach der Aufbewahrungsfrist gelöscht.${findings.length > 0 ? " Die Auswertung bleibt." : ""}`
            : "Hier wurde noch nichts gesagt."}
        </p>
      ) : (
        <div className="chat">
          <Beitraege
            beitraege={turns.map((t) => ({
              speaker: t.speaker as Beitrag["speaker"],
              content: t.content,
              optionId: t.optionId ?? undefined,
            }))}
            effekt={effekt}
          />
        </div>
      )}

      <p style={{ marginTop: 24 }}>
        <a className="button" href="/missions">
          Jetzt eine Mission für die echte Welt
        </a>
      </p>
    </main>
  );
}
