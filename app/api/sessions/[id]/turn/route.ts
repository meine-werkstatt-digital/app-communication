import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { hasApiKey, keyName } from "@/engine/providers";
import { ownsSession } from "@/lib/access-control";
import { checkMessage, decideTurn, remainingNotice, replyPending } from "@/lib/conversation-limits";
import { jobState, userMessage } from "@/lib/evaluation-job";
import { runTurn } from "@/engine/simulation";
import { id as newId } from "@/lib/id";
import { withSessionLock } from "@/lib/session-lock";
import type { PersonaState } from "@/db/schema";

/**
 * Ein Zug ist kurz: hoechstens 2000 Tokens. 60 Sekunden reichen und passen in
 * jeden Hosting-Tarif (E40).
 */
export const maxDuration = 60;

/** Laenger offen gelassen ist keine Antwortzeit mehr, sondern eine Pause. */
const MAX_RESPONSE_MS = 60 * 60 * 1000;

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

  // Erst pruefen, dann speichern: ein leerer oder riesiger Beitrag wuerde sonst
  // im Transkript stehen und einen Modellaufruf kosten.
  const body = (await request.json().catch(() => null)) as {
    message?: unknown;
    responseTimeMs?: unknown;
    modality?: unknown;
    turnIndex?: unknown;
  } | null;
  const checked = checkMessage(body?.message);
  if (!checked.ok) return new Response(checked.reason, { status: 400 });
  const { message } = checked;
  const responseTimeMs =
    typeof body?.responseTimeMs === "number" && Number.isFinite(body.responseTimeMs)
      ? Math.max(0, Math.min(Math.round(body.responseTimeMs), MAX_RESPONSE_MS))
      : null;
  const database = db();

  const session = await database.query.userSessions.findFirst({
    where: eq(schema.userSessions.id, sessionId),
  });
  if (!session) return new Response("Session unbekannt", { status: 404 });

  const [scenario, persona] = await Promise.all([
    database.query.scenarios.findFirst({ where: eq(schema.scenarios.id, session.scenarioId) }),
    database.query.personas.findFirst({ where: eq(schema.personas.id, session.personaId) }),
  ]);
  if (!scenario || !persona) return new Response("Szenario oder Persona fehlt", { status: 500 });

  // Prüfen und Speichern am Stück, sonst kommen zwei Geräte gleichzeitig durch.
  const accepted = await withSessionLock(sessionId, async (tx, current) => {
    if (!current) return new Response("Session unbekannt", { status: 404 });
    const turns = await tx.query.sessionTurns.findMany({
      where: eq(schema.sessionTurns.sessionId, sessionId),
      orderBy: asc(schema.sessionTurns.turnIndex),
    });

    // Obergrenze pruefen, bevor irgendetwas geschrieben oder bezahlt wird (E45).
    const gate = decideTurn(
      turns.filter((t) => t.speaker === "user").length,
      Boolean(current.endedAt),
    );
    if (!gate.allow) return new Response(gate.reason, { status: 409 });

    // Sonst wuerde die Bewertung ein Gespraech beenden, das schon weiter ist.
    if ((await jobState(sessionId, tx)).status === "running") {
      return new Response("Das Gespräch wird gerade ausgewertet.", { status: 409 });
    }

    // Der Browser sagt, an welcher Stelle er weiterschreibt. Stimmt das nicht, ist
    // der Beitrag nach einem Funkloch schon angekommen oder ein zweites Fenster
    // offen. Ein zweites Mal speichern wuerde doppelt kosten.
    if (typeof body?.turnIndex === "number" && body.turnIndex !== turns.length) {
      return new Response("Das Gespräch ist auf dem Server schon weiter.", { status: 412 });
    }

    if (replyPending(turns)) {
      return new Response("Die Figur antwortet noch. Sende gleich noch einmal.", { status: 423 });
    }

    const userTurnId = newId("trn");
    await tx.insert(schema.sessionTurns).values({
      id: userTurnId,
      sessionId,
      turnIndex: turns.length,
      speaker: "user",
      content: message,
      modality: body?.modality === "voice" ? "voice" : "text",
      responseTimeMs,
    });
    return { turns, gate, userTurnId };
  });
  if (accepted instanceof Response) return accepted;
  const { turns, gate, userTurnId } = accepted;
  const nextIndex = turns.length;

  const lastState: PersonaState =
    [...turns].reverse().find((t) => t.personaState)?.personaState ?? persona.initialState;

  const history = [
    ...turns.map((t) => ({ speaker: t.speaker as "user" | "persona", content: t.content })),
    { speaker: "user" as const, content: message },
  ];

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      // Bricht die Verbindung ab, wirft enqueue. Die Antwort ist dann trotzdem
      // bezahlt und soll gespeichert werden, also laeuft der Zug zu Ende.
      const send = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          // Der Browser ist weg.
        }
      };
      let saved = false;
      try {
        const result = await runTurn(
          {
            personaName: persona.name,
            personaRole: persona.role,
            personaDescription: persona.shortDescription,
            stateDynamics: persona.stateDynamics ?? [],
            typicalLines: persona.typicalLines ?? [],
            scenarioTitle: scenario.title,
            scenarioSituation: scenario.situation,
            isWinnable: scenario.isWinnable,
            exitThreshold: persona.exitThreshold,
            initialState: persona.initialState,
            state: lastState,
          },
          history,
          send,
        );

        if (!result.reply.trim() && !result.endsConversation) {
          throw new Error("Es kam keine Antwort an.");
        }

        // Der Grund steht mit im Datensatz: die Figur ist gegangen, oder die
        // Hoechstlaenge ist erreicht. Letzteres heisst, der Nutzer ist in der zur
        // Verfuegung stehenden Zeit nicht zum Punkt gekommen (E45).
        const endedBy = result.endsConversation ? "persona_exit" : gate.lastTurn ? "limit" : null;

        await withSessionLock(sessionId, async (tx) => {
          // Inzwischen gelöscht oder neu gespielt: dann gehört die Antwort zu
          // nichts mehr und darf nicht wieder auftauchen (E59).
          const [own] = await tx
            .select({ id: schema.sessionTurns.id })
            .from(schema.sessionTurns)
            .where(eq(schema.sessionTurns.id, userTurnId));
          if (!own) return;

          // Eine leere Antwort waere ein Zug ohne Inhalt: er wuerde das Transkript
          // verfaelschen und die Kennzahlen mitzaehlen. Lieber gar keinen Zug.
          if (result.reply.trim().length > 0) {
            await tx.insert(schema.sessionTurns).values({
              id: newId("trn"),
              sessionId,
              turnIndex: nextIndex + 1,
              speaker: "persona",
              content: result.reply,
              personaState: result.state,
              inputTokens: result.usage.input,
              outputTokens: result.usage.output,
            });
          }
          if (endedBy) {
            await tx
              .update(schema.userSessions)
              .set({ endedAt: new Date(), endedBy })
              .where(eq(schema.userSessions.id, sessionId));
          }
        });
        saved = true;

        if (process.env.LOG_TOKENS) {
          console.log(
            `[tokens] zug ${nextIndex + 1}: ein=${result.usage.input ?? "?"} aus=${result.usage.output ?? "?"}`,
          );
        }

        if (endedBy) {
          send("\n\n[[ENDE]]");
        } else {
          const hinweis = remainingNotice(gate.remaining);
          if (hinweis) send(`\n\n[[HINWEIS]] ${hinweis}`);
        }
      } catch (error) {
        console.error(`[zug] Session ${sessionId}, Zug ${nextIndex}:`, error);
        // Ohne Antwort gehoert auch der eigene Beitrag nicht ins Transkript. Der
        // Browser stellt ihn zurueck ins Feld, zum erneuten Senden.
        if (!saved) {
          await database
            .delete(schema.sessionTurns)
            .where(eq(schema.sessionTurns.id, userTurnId))
            .catch(() => {});
        }
        // userMessage entfernt, was nicht in den Browser gehoert.
        send(`\n\n[[FEHLER]] ${userMessage(error, "antwort")}`);
      } finally {
        try {
          controller.close();
        } catch {
          // Schon geschlossen, weil der Browser weg ist.
        }
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}
