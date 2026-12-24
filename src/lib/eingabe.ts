/**
 * Steuerzeichen, die beim Einfügen aus PDF oder Tabellen mitkommen können.
 * Man sieht sie nicht, und Postgres lehnt das Nullzeichen ab: der Eintrag ließe
 * sich nie speichern, ohne dass jemand sieht, warum (E63). Umbruch und
 * Tabulator bleiben.
 */
const STEUERZEICHEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Text aus einer Eingabe, ohne unsichtbare Steuerzeichen und Rand. */
export function klartext(wert: unknown): string {
  return typeof wert === "string" ? wert.replace(STEUERZEICHEN, "").trim() : "";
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
