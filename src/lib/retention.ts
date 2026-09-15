/**
 * Aufbewahrung von Rohtranskripten.
 *
 * Gespraechsverlaeufe sind der sensibelste Teil der Daten und gleichzeitig der
 * am schnellsten wertlose: was zaehlt, sind die Bewertungen und die
 * Kalibrierung, nicht der Wortlaut von vor drei Monaten. Wer den Wortlaut
 * loescht, verliert nichts am Training und senkt das Schadensausmass deutlich
 * (docs/07-architektur.md).
 */

export const DEFAULT_RETENTION_DAYS = 90;

/**
 * Die geltende Frist. Ueber `RETENTION_DAYS` verstellbar, damit sie nicht im
 * Code steht, wenn sich die Datenschutzlage aendert.
 *
 * Unsinnige Werte fallen auf den Standard zurueck statt alles zu loeschen:
 * eine Null in der Umgebungsvariable darf nicht die gesamte Historie kosten.
 */
export function retentionDays(env: Record<string, string | undefined> = process.env): number {
  const raw = Number(env.RETENTION_DAYS);
  if (!Number.isFinite(raw) || raw < 1) return DEFAULT_RETENTION_DAYS;
  return Math.floor(raw);
}

export type TurnLike = { id: string; createdAt: Date };

/** Grenzdatum: alles davor darf weg. */
export function cutoffDate(days: number, now = new Date()): Date {
  return new Date(now.getTime() - days * 86400000);
}

/** Welche Zuege aelter als die Frist sind. */
export function expiredTurns(turns: TurnLike[], days: number, now = new Date()): TurnLike[] {
  const cutoff = cutoffDate(days, now).getTime();
  return turns.filter((t) => t.createdAt.getTime() < cutoff);
}

/** Ein Satz zum Stand, oder die Aussage, dass nichts ansteht. */
export function describeRetention(expired: number, total: number, days: number): string {
  if (total === 0) return "Noch keine Gespraechsverlaeufe gespeichert.";
  if (expired === 0) {
    return `${total} gespeicherte Beitraege, keiner aelter als ${days} Tage.`;
  }
  return `${expired} von ${total} Beitraegen sind aelter als ${days} Tage und koennen geloescht werden. Bewertungen und Kalibrierung bleiben erhalten.`;
}
