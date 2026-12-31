/**
 * Aufbewahrung von Rohtranskripten.
 *
 * Gespraechsverlaeufe sind der sensibelste Teil der Daten und gleichzeitig der
 * am schnellsten wertlose: was zaehlt, sind die Bewertungen und die
 * Kalibrierung, nicht der Wortlaut von vor drei Monaten. Wer den Wortlaut
 * loescht, verliert nichts am Training und senkt das Schadensausmass deutlich
 * (docs/07-architektur.md).
 */

import { anzahl } from "./labels";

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

export type TurnLike = { sessionId: string; createdAt: Date };

/** Grenzdatum: alles davor darf weg. */
export function cutoffDate(days: number, now = new Date()): Date {
  return new Date(now.getTime() - days * 86400000);
}

/**
 * Welche Beiträge gelöscht werden dürfen.
 *
 * Ein Gespräch ist eine Einheit: ist sein ältester Beitrag über der Frist, geht
 * der ganze Wortlaut. Ein halbes Gespräch lässt sich weder fortsetzen noch
 * bewerten (E60).
 */
export function expiredTurns<T extends TurnLike>(turns: T[], days: number, now = new Date()): T[] {
  const cutoff = cutoffDate(days, now).getTime();
  const expired = new Set(
    turns.filter((t) => t.createdAt.getTime() < cutoff).map((t) => t.sessionId),
  );
  return turns.filter((t) => expired.has(t.sessionId));
}

/** Ein Satz zum Stand, oder die Aussage, dass nichts ansteht. */
export function describeRetention(expired: number, total: number, days: number): string {
  if (total === 0) return "Noch keine Gesprächsverläufe gespeichert.";
  if (expired === 0) {
    return total === 1
      ? `1 gespeicherter Beitrag, nicht älter als ${days} Tage.`
      : `${total} gespeicherte Beiträge, keiner älter als ${days} Tage.`;
  }
  const anteil = `${expired} von ${anzahl(total, "Beitrag", "Beiträgen")}`;
  const bleibt = "Auswertungen und Vorhersagen bleiben erhalten.";
  if (expired === 1) {
    return `${anteil} gehört zu einem Gespräch, das vor mehr als ${days} Tagen begonnen hat, und kann gelöscht werden. ${bleibt}`;
  }
  return `${anteil} gehören zu Gesprächen, die vor mehr als ${days} Tagen begonnen haben, und können gelöscht werden. ${bleibt}`;
}
