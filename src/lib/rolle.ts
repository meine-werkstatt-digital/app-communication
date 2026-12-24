/**
 * Erkennt, ob im Rollenfeld ein Name mit Anrede steht ("Herr Muster").
 *
 * Reale Personen werden nur mit Rolle erfasst (Regel 5 in CLAUDE.md). Bisher
 * stand das nur neben dem Feld. Die Prüfung ist eine Wortregel mit bekannter
 * Lücke: ein bloßer Name ohne Anrede fällt nicht auf.
 */
const ANREDE = /(?:^|[\s,(])(?:Herrn?|Frau|Hr\.|Fr\.|Dr\.|Prof\.)\s+(\p{Lu}[\p{L}-]*)/gu;

/** Großgeschriebene Wörter, die nach einer Anrede keinen Namen bilden. */
const KEIN_NAME = new Set(["Anfang", "Mitte", "Ende", "Dr", "Prof", "Doktor", "Professor", "Ing", "Med"]);

export function nenntNamen(rolle: string): boolean {
  return [...rolle.matchAll(ANREDE)].some((treffer) => !KEIN_NAME.has(treffer[1]));
}

export const NAME_HINWEIS =
  "Bitte nur die Rolle eintragen, keinen Namen. Zum Beispiel: Inhaber Tischlerei, etwa 10 Mitarbeiter.";
