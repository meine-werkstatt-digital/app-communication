import { and, eq, sql } from "drizzle-orm";
import { after } from "next/server";
import { db, schema } from "@/db";
import { zeileWenn } from "@/db/bedingt";
import { nochmal } from "@/db/nochmal";
import { hasApiKey, keyName } from "@/engine/providers";
import { ownsSession } from "@/lib/access-control";
import { checkMessage, decideTurn, remainingNotice, replyPending } from "@/lib/conversation-limits";
import { latestJobIs, readSession, turnCountIs, userMessage } from "@/lib/evaluation-job";
import { kontingentHinweis, zaehleAnfrage } from "@/lib/kontingent";
import { runTurn } from "@/engine/simulation";
import { id as newId } from "@/lib/id";
import type { PersonaState } from "@/db/schema";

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
  const { id } = await params;
  try {
    return await zug(request, id);
  } catch (error) {
    // Ohne das hier käme ein 500 ohne Text, und der Nutzer erführe nicht, woran
    // es liegt. Während des Streams fängt `spielen` selbst.
    console.error(`[zug] Session ${id} nicht angenommen:`, error);
    return new Response(userMessage(error, "antwort"), { status: 503 });
  }
}

async function zug(request: Request, sessionId: string): Promise<Response> {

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

  const schluss = await kontingentHinweis();
  if (schluss) return new Response(schluss, { status: 429 });

  const annehmen = async () => {
    const { session: current, turns, lastJob, job } = await readSession(sessionId);
    if (!current) return new Response("Session unbekannt", { status: 404 });

    // Obergrenze pruefen, bevor irgendetwas geschrieben oder bezahlt wird (E45).
    const gate = decideTurn(
      turns.filter((t) => t.speaker === "user").length,
      Boolean(current.endedAt),
    );
    if (!gate.allow) return new Response(gate.reason, { status: 409 });

    // Sonst wuerde die Bewertung ein Gespraech beenden, das schon weiter ist.
    if (job.status === "running") {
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
    const [created] = await database.batch([
      database
        .insert(schema.sessionTurns)
        .select(
          zeileWenn(
            schema.sessionTurns,
            {
              id: userTurnId,
              sessionId,
              turnIndex: turns.length,
              speaker: "user",
              content: message,
              modality: body?.modality === "voice" ? "voice" : "text",
              responseTimeMs,
            },
            sql`${turnCountIs(sessionId, turns.length)}
              and ${latestJobIs(sessionId, lastJob?.id ?? null)}
              and exists (select 1 from ${schema.userSessions}
                where ${schema.userSessions.id} = ${sessionId} and ${schema.userSessions.endedAt} is null)`,
          ),
        )
        .returning({ id: schema.sessionTurns.id }),
      zaehleAnfrage(
        database,
        sql`exists (select 1 from ${schema.sessionTurns} where ${schema.sessionTurns.id} = ${userTurnId})`,
      ),
    ]);
    return created.length ? { turns, gate, userTurnId } : null;
  };

  // Kommt zwischen Prüfen und Speichern ein zweites Gerät dazwischen, schreibt
  // die Anweisung nichts. Dann noch einmal prüfen, und der Grund steht da (E79).
  let accepted: Awaited<ReturnType<typeof annehmen>> = null;
  for (let versuch = 0; versuch < 3 && !accepted; versuch++) accepted = await annehmen();
  if (!accepted) return new Response("Das Gespräch ist auf dem Server schon weiter.", { status: 412 });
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
  const spielen = async (controller: ReadableStreamDefaultController) => {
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
          world: scenario.world,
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

      // Inzwischen gelöscht oder neu gespielt: dann gehört die Antwort zu
      // nichts mehr und darf nicht wieder auftauchen (E59).
      const beitragSteht = sql`exists (select 1 from ${schema.sessionTurns}
        where ${schema.sessionTurns.id} = ${userTurnId})`;
      const replyId = newId("trn");
      await nochmal(() => database.batch([
        // Eine leere Antwort waere ein Zug ohne Inhalt: er wuerde das Transkript
        // verfaelschen und die Kennzahlen mitzaehlen. Lieber gar keinen Zug.
        database
          .insert(schema.sessionTurns)
          .select(
            zeileWenn(
              schema.sessionTurns,
              {
                id: replyId,
                sessionId,
                turnIndex: nextIndex + 1,
                speaker: "persona",
                content: result.reply,
                personaState: result.state,
                inputTokens: result.usage.input,
                outputTokens: result.usage.output,
              },
              sql`${beitragSteht} and ${result.reply.trim().length > 0 ? 1 : 0} = 1`,
            ),
          )
          // Beim zweiten Versuch steht sie vielleicht schon da.
          .onConflictDoNothing({ target: schema.sessionTurns.id }),
        ...(endedBy
          ? [
              database
                .update(schema.userSessions)
                .set({ endedAt: new Date(), endedBy })
                .where(and(eq(schema.userSessions.id, sessionId), beitragSteht)),
            ]
          : []),
      ]));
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
  };

  const stream = new ReadableStream({
    start(controller) {
      // Ohne `after` beendet Cloudflare die Arbeit, sobald der Browser weg ist.
      after(spielen(controller));
    },
  });

  return new Response(stream, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}
