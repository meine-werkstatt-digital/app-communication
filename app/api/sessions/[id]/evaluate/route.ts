import { after } from "next/server";
import { hasApiKey, keyName } from "@/engine/providers";
import { jobState, runEvaluation, startEvaluation, userMessage } from "@/lib/evaluation-job";
import { ownsSession } from "@/lib/access-control";

/**
 * Die Bewertung wird angenommen, nicht abgewartet.
 *
 * POST nimmt den Auftrag an und antwortet sofort mit dem Stand, hält die
 * Verbindung aber offen, bis die Bewertung steht. Solange sie offen ist,
 * arbeitet Cloudflare ohne Zeitgrenze weiter. Schließt der Nutzer die Seite,
 * bleibt nur noch eine kurze Frist (E80). GET liefert den Stand.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return starten(id).catch((error) => gescheitert(id, error));
}

/** Ohne das käme ein 500 ohne Text. */
function gescheitert(sessionId: string, error: unknown): Response {
  console.error(`[bewertung] Session ${sessionId}:`, error);
  return Response.json({ error: userMessage(error) }, { status: 503 });
}

async function starten(sessionId: string): Promise<Response> {

  if (!(await ownsSession(sessionId))) {
    return Response.json({ error: "Session unbekannt" }, { status: 404 });
  }

  if (!hasApiKey()) {
    return Response.json(
      { error: `${keyName()} ist nicht gesetzt. Feedback nicht verfügbar.` },
      { status: 503 },
    );
  }

  const started = await startEvaluation(sessionId);
  if (!started.ok) {
    // Ein bereits ausgewertetes Gespraech ist kein Fehler fuer den Nutzer.
    if (started.status === 409) return Response.json({ status: "done" });
    return Response.json({ error: started.error }, { status: started.status });
  }

  const running = JSON.stringify({ status: "running" });
  const headers = { "content-type": "application/json", "cache-control": "no-store" };
  if (started.alreadyRunning) return new Response(running, { status: 202, headers });

  const done = runEvaluation(sessionId, started.jobId);
  after(done);

  const encoder = new TextEncoder();
  let puls: ReturnType<typeof setInterval>;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(running));
      // Leerzeichen, damit unterwegs niemand die stille Verbindung schließt.
      puls = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(" "));
        } catch {
          clearInterval(puls);
        }
      }, 10_000);
      void done.then(() => {
        clearInterval(puls);
        try {
          controller.close();
        } catch {
          // Der Browser ist schon weg.
        }
      });
    },
    cancel: () => clearInterval(puls),
  });
  return new Response(stream, { status: 202, headers });
}

/** Stand des Auftrags. Die Seite fragt das im Sekundentakt ab. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return stand(id).catch((error) => gescheitert(id, error));
}

async function stand(sessionId: string): Promise<Response> {

  if (!(await ownsSession(sessionId))) {
    return Response.json({ error: "Session unbekannt" }, { status: 404 });
  }

  const state = await jobState(sessionId);
  return Response.json(state, { headers: { "cache-control": "no-store" } });
}
