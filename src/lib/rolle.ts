/**
 * Erkennt Namen mit Anrede ("Herr Muster").
 *
 * Reale Personen werden nur mit Rolle erfasst (Regel 5 in CLAUDE.md). Die
 * Prüfung ist eine Wortregel mit bekannter Lücke: ein bloßer Name ohne Anrede
 * fällt nicht auf.
 */
const ANREDE =
  /(?:^|(?<artikel>\p{L}+)\s+|[\s,.(])(?:Herrn?|Frau|Hr\.|Fr\.|Dr\.|Prof\.)\s+(?<name>\p{Lu}[\p{L}-]*)/gu;

/** Großgeschriebene Wörter, die nach einer Anrede keinen Namen bilden. */
const KEIN_NAME = new Set(["Anfang", "Mitte", "Ende", "Dr", "Prof", "Doktor", "Professor", "Ing", "Med"]);

/** "die Frau Interesse gezeigt hat": nach diesen Wörtern ist "Frau" meist keine Anrede. */
const ARTIKEL = /^(?:die|der|dem|den|eine[rmn]?|ein|diese[rmn]?|jede[rmn]?|keine[rmn]?|meine[rmn]?|seine[rmn]?|ihre[rmn]?)$/i;

/**
 * @param freitext In ganzen Sätzen folgt auf "die Frau" oft ein Hauptwort. Dort
 *   zählt die Anrede nur ohne Artikel davor.
 */
export function nenntNamen(text: string, freitext = false): boolean {
  return [...text.matchAll(ANREDE)].some(({ groups }) => {
    if (KEIN_NAME.has(groups?.name ?? "")) return false;
    return !(freitext && ARTIKEL.test(groups?.artikel ?? ""));
  });
}

/**
 * Felder, in denen Personen vorkommen können. Browser und Server prüfen
 * dieselbe Liste. Titel und Ort fehlen mit Absicht: dort sind Namen von Firmen
 * und Hallen richtig.
 */
export const OHNE_NAMEN = {
  reflexion: ["situation", "personRole", "whatWorked", "whatWasHard", "outcome", "ownFeeling"],
  mission: ["trigger", "action", "predictedFear"],
  ergebnis: ["actualOutcome"],
  veranstaltung: ["goal", "audience"],
} as const;

export const NAME_HINWEIS =
  "Bitte nur die Rolle eintragen, keinen Namen. Zum Beispiel: Inhaber Tischlerei, etwa 10 Mitarbeiter.";
