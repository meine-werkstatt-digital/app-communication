import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { Chat } from "./chat";

export const dynamic = "force-dynamic";

export default async function SessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ replayFrom?: string }>;
}) {
  const { sessionId } = await params;
  const { replayFrom } = await searchParams;
  const database = db();

  const session = await database.query.userSessions.findFirst({
    where: eq(schema.userSessions.id, sessionId),
  });
  if (!session) notFound();

  const [scenario, turns] = await Promise.all([
    database.query.scenarios.findFirst({ where: eq(schema.scenarios.id, session.scenarioId) }),
    database.query.sessionTurns.findMany({
      where: eq(schema.sessionTurns.sessionId, sessionId),
      orderBy: asc(schema.sessionTurns.turnIndex),
    }),
  ]);
  if (!scenario) notFound();

  return (
    <main>
      <h2>{scenario.title}</h2>
      <div className="card">
        <p>{scenario.situation}</p>
        <p className="muted">
          <strong>Ziel:</strong> {scenario.goal}
        </p>
      </div>

      {replayFrom && (
        <div className="notice">
          Replay ab Beitrag {replayFrom}. Alles danach wurde verworfen. Antworte an dieser
          Stelle anders und schau, wie die Figur reagiert.
        </div>
      )}

      <Chat
        sessionId={sessionId}
        initialTurns={turns.map((t) => ({
          turnIndex: t.turnIndex,
          speaker: t.speaker,
          content: t.content,
        }))}
        ended={Boolean(session.endedAt)}
      />
    </main>
  );
}
