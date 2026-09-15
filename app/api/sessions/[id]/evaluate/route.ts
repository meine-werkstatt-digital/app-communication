import { after } from "next/server";
import { hasApiKey, keyName } from "@/engine/providers";
import { jobState, runEvaluation, startEvaluation } from "@/lib/evaluation-job";
import { ownsSession } from "@/lib/access-control";

/**
 * Die Bewertung wird angenommen, nicht abgewartet.
 *
 * POST nimmt den Auftrag an und antwortet sofort. Die Arbeit laeuft danach in
 * `after`, also nachdem die Antwort raus ist. GET liefert den Stand.
 *
 * Damit haengt die Seite nicht mehr minutenlang, und die Funktionslaufzeit muss
 * nicht mehr auf 300 Sekunden stehen (E40).
 */
export const maxDuration = 60;

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: sessionId } = await params;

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

  if (!started.alreadyRunning) {
    after(() => runEvaluation(sessionId, started.jobId));
  }

  return Response.json({ status: "running" }, { status: 202 });
}

/** Stand des Auftrags. Die Seite fragt das im Sekundentakt ab. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: sessionId } = await params;

  if (!(await ownsSession(sessionId))) {
    return Response.json({ error: "Session unbekannt" }, { status: 404 });
  }

  const state = await jobState(sessionId);
  return Response.json(state, { headers: { "cache-control": "no-store" } });
}
