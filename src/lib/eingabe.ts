/**
 * Steuerzeichen, die beim Einfügen aus PDF oder Tabellen mitkommen können.
 * Man sieht sie nicht, und eine Datenbank kann am Nullzeichen den Text abschneiden
 * oder ablehnen, ohne dass jemand sieht, warum (E63). Umbruch und
 * Tabulator bleiben.
 */
const STEUERZEICHEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Text aus einer Eingabe, ohne unsichtbare Steuerzeichen und Rand.
 *
 * Ein Formular schickt jeden Umbruch als zwei Zeichen. Ungeändert wäre der Text auf dem
 * Server länger als im Browser und könnte dort an der Höchstlänge scheitern.
 */
export function klartext(wert: unknown): string {
  return typeof wert === "string"
    ? wert.replace(/\r\n/g, "\n").replace(STEUERZEICHEN, "").trim()
    : "";
}

/** Höchstlänge eines Formularfelds, wie ein Beitrag im Gespräch (E52). */
export const MAX_FELD = 2000;

/**
 * Hinweis bei zu langem Text, sonst null. Bewusst kein `maxLength` im Formular:
 * das schneidet Eingefügtes ab, ohne es zu sagen.
 */
export function zuLang(wert: string): string | null {
  return wert.length > MAX_FELD
    ? `Das ist zu lang. Höchstens ${MAX_FELD} Zeichen, gerade sind es ${wert.length}.`
    : null;
}

/**
 * Hinweis, wenn nur Leerzeichen dastehen, sonst null. Ohne ihn sagt der Browser
 * "Bitte das geforderte Format einhalten", und niemand weiß, welches.
 */
export function nurLeer(wert: string): string | null {
  return wert !== "" && !wert.trim()
    ? "Hier stehen nur Leerzeichen. Bitte etwas eintragen oder das Feld leeren."
    : null;
}
