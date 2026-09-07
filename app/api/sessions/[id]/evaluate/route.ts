import { asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { hasApiKey } from "@/engine/client";
import { evaluateSession } from "@/engine/evaluation";
import { id as newId } from "@/lib/id";

export const maxDuration = 300;

/** Bewertet eine abgeschlossene Session und schreibt die Befunde. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: sessionId } = await params;

  if (!hasApiKey()) {
    return Response.json(
      { error: "Kein ANTHROPIC_API_KEY gesetzt. Feedback nicht verfügbar." },
      { status: 503 },
    );
  }

  const database = db();
  const session = await database.query.userSessions.findFirst({
    where: eq(schema.userSessions.id, sessionId),
  });
  if (!session) return Response.json({ error: "Session unbekannt" }, { status: 404 });

  const existing = await database.query.evaluations.findMany({
    where: eq(schema.evaluations.sessionId, sessionId),
  });
  if (existing.length) return Response.json({ ok: true, cached: true });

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
  if (!scenario) return Response.json({ error: "Szenario fehlt" }, { status: 500 });

  if (turns.filter((t) => t.speaker === "user").length < 2) {
    return Response.json(
      { error: "Zu wenige Beiträge für eine Bewertung. Führe das Gespräch weiter." },
      { status: 400 },
    );
  }

  const findings = await evaluateSession(
    {
      scenarioGoal: scenario.goal,
      scenarioSituation: scenario.situation,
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

  if (findings.length) {
    await database.insert(schema.evaluations).values(
      findings.map((f) => ({
        id: newId("evl"),
        sessionId,
        skillId: f.skill_id,
        principleId: f.principle_id,
        observation: f.observation,
        quote: f.quote,
        nextStep: f.next_step,
        source: "model_judgment",
        confidence: f.confidence,
        score: f.score,
        replayFromTurn: f.replay_from_turn,
      })),
    );
  }

  if (!session.endedAt) {
    await database
      .update(schema.userSessions)
      .set({ endedAt: new Date(), endedBy: "user" })
      .where(eq(schema.userSessions.id, sessionId));
  }

  return Response.json({ ok: true, count: findings.length });
}
