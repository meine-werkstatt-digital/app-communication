import { userMessage } from "@/lib/ki-fehler";
import { stelleRueckfrage } from "@/lib/rueckfrage";

/** Mehr Schritte hat kein vorbereitetes Gespräch. Dieselbe Grenze wie beim Speichern. */
const MAX_WEG = 50;

/** Eine Rückfrage an die KI. Der einzige Aufruf eines Modells in der App (E90). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as {
    weg?: unknown;
    gewaehlt?: unknown;
    frage?: unknown;
  } | null;
  const weg = body?.weg;
  if (!Array.isArray(weg) || weg.length > MAX_WEG || !weg.every((w) => typeof w === "string")) {
    return new Response("Der Stand des Gesprächs ist unlesbar.", { status: 400 });
  }
  try {
    const ergebnis = await stelleRueckfrage(id, weg, body?.gewaehlt === true, body?.frage);
    return ergebnis.ok
      ? Response.json(ergebnis.rueckfrage, { headers: { "cache-control": "no-store" } })
      : new Response(ergebnis.error, { status: ergebnis.status });
  } catch (error) {
    console.error(`[rueckfrage] Session ${id}:`, error);
    return new Response(userMessage(error), { status: 503 });
  }
}
