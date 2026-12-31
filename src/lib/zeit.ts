/**
 * Datum und Uhrzeit, immer in deutscher Zeit.
 *
 * Der Server läuft beim Hoster in der Regel in UTC. Ohne feste Zeitzone stehen
 * Gespräche mit ein bis zwei Stunden Versatz da, und der Tagesplan springt
 * erst nachts um eins oder zwei auf den neuen Tag um (E51).
 */
export const ZEITZONE = "Europe/Berlin";

// Einmal gebaut statt je Datum: das Bauen ist der teure Teil, und die Startseite
// vergleicht jedes Gespräch mit heute.
const KALENDERTAG = new Intl.DateTimeFormat("en-US", {
  timeZone: ZEITZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const DATUM = new Intl.DateTimeFormat("de-DE", { timeZone: ZEITZONE });
const DATUM_UHRZEIT = new Intl.DateTimeFormat("de-DE", {
  timeZone: ZEITZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Der Kalendertag in deutscher Zeit, als JJJJ-MM-TT. */
export function tag(date: Date): string {
  const teile = KALENDERTAG.formatToParts(date);
  const teil = (type: string) => teile.find((t) => t.type === type)?.value ?? "";
  return `${teil("year")}-${teil("month")}-${teil("day")}`;
}

/** Fortlaufende Tagesnummer, zum Zählen von Abständen in ganzen Tagen. */
export function tagesnummer(date: Date): number {
  return Math.floor(Date.parse(`${tag(date)}T00:00:00Z`) / 86400000);
}

export function datum(date: Date, options?: Intl.DateTimeFormatOptions): string {
  // Lange Listen brauchen nur das gewöhnliche Datum.
  if (!options) return DATUM.format(date);
  return date.toLocaleDateString("de-DE", { ...options, timeZone: ZEITZONE });
}

export function datumUhrzeit(date: Date): string {
  return DATUM_UHRZEIT.format(date);
}
