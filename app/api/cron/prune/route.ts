import { secretsMatch } from "@/lib/access";
import { pruneExpired } from "@/lib/prune";
import { cutoffDate, retentionDays } from "@/lib/retention";

/**
 * Loescht Rohtranskripte, die aelter als die Frist sind.
 *
 * Vorher war die Aufbewahrungsfrist ein Knopf unter /daten. Ein Knopf, den
 * jemand druecken muss, ist keine Frist, sondern eine Absicht. Jetzt laeuft es
 * nach Plan (E43).
 *
 * Bewertungen, Kalibrierung und Fortschritt bleiben. Was das Training
 * ausmacht, sind die Befunde, nicht der Wortlaut von vor drei Monaten.
 *
 * Schutz: Vercel schickt `Authorization: Bearer <CRON_SECRET>`. Ohne gesetztes
 * Geheimnis antwortet der Endpunkt gar nicht, statt offen zu stehen.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json(
      {
        ok: false,
        problem:
          "CRON_SECRET ist nicht gesetzt. Ohne Geheimnis bleibt dieser Endpunkt geschlossen.",
      },
      { status: 503 },
    );
  }

  // Zweite Pruefung. Der Proxy hat schon geprueft, aber diese Route
  // loescht Daten und soll nicht davon abhaengen, dass davor jemand aufpasst.
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ") || !(await secretsMatch(header.slice(7), secret))) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const days = retentionDays();
  const removed = await pruneExpired(days);

  const summary = {
    ok: true,
    geloescht: removed,
    frist: days,
    aelterAls: cutoffDate(days).toISOString(),
  };
  // Im Log, damit nachvollziehbar ist, dass die Frist wirklich laeuft.
  console.log(`[aufbewahrung] ${removed} Beitraege aelter als ${days} Tage geloescht`);
  return Response.json(summary, { headers: { "cache-control": "no-store" } });
}
