import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { wegAus } from "@/engine/dialog";
import { hasApiKey } from "@/engine/providers";
import { startSession } from "@/lib/actions";
import { ladeGespraech } from "@/lib/training";
import { StartKnopf } from "../../start-knopf";
import { Training } from "./training";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gespräch" };

export default async function SessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const gespraech = await ladeGespraech(sessionId);
  if (!gespraech) notFound();
  const { session, scenario, turns, steps, alt } = gespraech;

  // Beendet, aber nicht mehr spielbar: Wortlaut abgelaufen, Dialog überarbeitet oder
  // ein freies Gespräch von früher. Dann gibt es hier nur noch das Feedback.
  const spielbar = steps && (session.endedAt === null || turns.length > 0);
  const rueckfragen = spielbar
    ? await db()
        .select()
        .from(schema.rueckfragen)
        .where(eq(schema.rueckfragen.sessionId, sessionId))
        .orderBy(asc(schema.rueckfragen.createdAt))
    : [];

  return (
    <main>
      <h2>{scenario.title}</h2>
      <div className="card">
        <p>{scenario.situation}</p>
        <p className="muted" style={{ margin: 0 }}>
          <strong>Ziel:</strong> {scenario.goal}
        </p>
      </div>

      {spielbar ? (
        <Training
          sessionId={sessionId}
          steps={steps}
          gespeichert={wegAus(turns)}
          replay={
            session.replayFromTurn === null
              ? null
              : { fromTurn: session.replayFromTurn, oldText: session.replayOldText }
          }
          rueckfragen={rueckfragen.map((r) => ({
            id: r.id,
            stepId: r.stepId,
            question: r.question,
            answer: r.answer,
          }))}
          kiBereit={hasApiKey()}
        />
      ) : (
        <div className="card">
          <p>
            {session.endedAt
              ? "Das Gespräch ist beendet."
              : alt
                ? "Das war ein freies Gespräch mit der KI. Die gibt es nicht mehr, das Training läuft jetzt mit vorbereiteten Antworten."
                : "Dieses Gespräch wurde inzwischen überarbeitet und lässt sich nicht fortsetzen."}
          </p>
          <div className="actions">
            {turns.length > 0 || session.endedAt ? (
              <a className="button" href={`/train/${sessionId}/feedback`}>
                {session.endedAt ? "Feedback ansehen" : "Verlauf ansehen"}
              </a>
            ) : null}
            <form action={startSession}>
              <input type="hidden" name="scenarioId" value={scenario.id} />
              <StartKnopf className="secondary">Neu starten</StartKnopf>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
