import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { hasApiKey, keyName } from "@/engine/providers";
import { ownsSession } from "@/lib/access-control";
import { runTurn } from "@/engine/simulation";
import { id as newId } from "@/lib/id";
import type { PersonaState } from "@/db/schema";

/**
 * Ein Zug ist kurz: hoechstens 2000 Tokens. 60 Sekunden reichen und passen in
 * jeden Hosting-Tarif (E40).
 */
export const maxDuration = 60;

/**
 * Ein Gesprächszug. Nimmt den Nutzerbeitrag entgegen, streamt die Antwort der
 * Figur zurück und schreibt beide Züge plus den neuen verdeckten Zustand.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: sessionId } = await params;

  // Erst Eigentuemerschaft, dann Konfiguration. Sonst verraet die Fehlermeldung
  // einem Fremden mehr ueber die Installation als noetig.
  if (!(await ownsSession(sessionId))) {
    return new Response("Session unbekannt", { status: 404 });
  }

  if (!hasApiKey()) {
    return new Response(
      `${keyName()} ist nicht gesetzt. Simulation nicht verfügbar.`,
      { status: 503 },
    );
  }

  const body = (await request.json()) as {
    message: string;
    responseTimeMs?: number;
    modality?: string;
  };
  const database = db();

  const session = await database.query.userSessions.findFirst({
    where: eq(schema.userSessions.id, sessionId),
  });
  if (!session) return new Response("Session unbekannt", { status: 404 });

  const [scenario, persona, turns] = await Promise.all([
    database.query.scenarios.findFirst({ where: eq(schema.scenarios.id, session.scenarioId) }),
    database.query.personas.findFirst({ where: eq(schema.personas.id, session.personaId) }),
    database.query.sessionTurns.findMany({
      where: eq(schema.sessionTurns.sessionId, sessionId),
      orderBy: asc(schema.sessionTurns.turnIndex),
    }),
  ]);
  if (!scenario || !persona) return new Response("Szenario oder Persona fehlt", { status: 500 });

  const lastState: PersonaState =
    [...turns].reverse().find((t) => t.personaState)?.personaState ?? persona.initialState;

  const nextIndex = turns.length;
  await database.insert(schema.sessionTurns).values({
    id: newId("trn"),
    sessionId,
    turnIndex: nextIndex,
    speaker: "user",
    content: body.message,
    modality: body.modality === "voice" ? "voice" : "text",
    responseTimeMs: body.responseTimeMs ?? null,
  });

  const history = [
    ...turns.map((t) => ({ speaker: t.speaker as "user" | "persona", content: t.content })),
    { speaker: "user" as const, content: body.message },
  ];

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const result = await runTurn(
          {
            personaName: persona.name,
            personaRole: persona.role,
            personaDescription: persona.shortDescription,
            stateDynamics: persona.stateDynamics ?? [],
            typicalLines: persona.typicalLines ?? [],
            scenarioSituation: scenario.situation,
            isWinnable: scenario.isWinnable,
            exitThreshold: persona.exitThreshold,
            state: lastState,
          },
          history,
          (delta) => controller.enqueue(encoder.encode(delta)),
        );

        // Eine leere Antwort waere ein Zug ohne Inhalt: er wuerde das Transkript
        // verfaelschen und die Kennzahlen mitzaehlen. Lieber gar keinen Zug.
        if (result.reply.trim().length > 0) {
          await database.insert(schema.sessionTurns).values({
            id: newId("trn"),
            sessionId,
            turnIndex: nextIndex + 1,
            speaker: "persona",
            content: result.reply,
            personaState: result.state,
          });
        }

        if (result.endsConversation) {
          await database
            .update(schema.userSessions)
            .set({ endedAt: new Date(), endedBy: "persona_exit" })
            .where(eq(schema.userSessions.id, sessionId));
          controller.enqueue(encoder.encode("\n\n[[ENDE]]"));
        }
      } catch (error) {
        controller.enqueue(encoder.encode(`\n\n[[FEHLER]] ${(error as Error).message}`));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}
