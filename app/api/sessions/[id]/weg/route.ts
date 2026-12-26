import { userMessage } from "@/lib/ki-fehler";
import { speichereWeg } from "@/lib/training";

/** Mehr Schritte hat kein vorbereitetes Gespräch. */
const MAX_WEG = 50;

/** Speichert den Weg durch ein vorbereitetes Gespräch. Ohne KI (E89). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as { weg?: unknown } | null;
  const weg = body?.weg;
  if (!Array.isArray(weg) || weg.length > MAX_WEG || !weg.every((w) => typeof w === "string")) {
    return new Response("Der Stand des Gesprächs ist unlesbar.", { status: 400 });
  }
  try {
    const ergebnis = await speichereWeg(id, weg);
    return ergebnis.ok
      ? new Response(null, { status: 204 })
      : new Response(ergebnis.error, { status: ergebnis.status });
  } catch (error) {
    console.error(`[weg] Session ${id} nicht gespeichert:`, error);
    return new Response(userMessage(error), { status: 503 });
  }
}
