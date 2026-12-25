import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { replyPending } from "@/lib/conversation-limits";
import { jobState } from "@/lib/evaluation-job";
import { replayStage } from "@/lib/replay";
import { Chat } from "./chat";
import { ReplayStatus } from "./replay-status";

export const dynamic = "force-dynamic";

export default async function SessionPage({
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

  const [scenario, turns, evaluation] = await Promise.all([
    database.query.scenarios.findFirst({ where: eq(schema.scenarios.id, session.scenarioId) }),
    database.query.sessionTurns.findMany({
      where: eq(schema.sessionTurns.sessionId, sessionId),
      orderBy: asc(schema.sessionTurns.turnIndex),
    }),
    jobState(sessionId),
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

      <ReplayStatus
        stage={replayStage(session.replayFromTurn, turns, evaluation.status === "done")}
      />

      <Chat
        sessionId={sessionId}
        initialTurns={turns.map((t) => ({
          turnIndex: t.turnIndex,
          speaker: t.speaker,
          content: t.content,
        }))}
        ended={Boolean(session.endedAt)}
        replaying={session.replayFromTurn !== null}
        awaitingReply={!session.endedAt && replyPending(turns)}
      />
    </main>
  );
}
