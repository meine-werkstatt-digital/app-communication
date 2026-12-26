/** Regeln für Rückfragen an die KI, ohne Datenbank. Der Browser prüft damit vorab. */
import { klartext } from "./eingabe";
import { findeNamen, namensHinweis } from "./rolle";

/** Eine kurze Rückfrage, kein Aufsatz. */
export const MAX_FRAGE = 300;

/** Prüft die Frage, bevor etwas gezählt oder übertragen wird. */
export function pruefeFrage(raw: unknown): { ok: true; frage: string } | { ok: false; error: string } {
  const frage = klartext(raw);
  if (!frage) return { ok: false, error: "Schreib zuerst deine Frage." };
  if (frage.length > MAX_FRAGE) {
    return {
      ok: false,
      error: `Die Frage ist zu lang. Höchstens ${MAX_FRAGE} Zeichen, gerade sind es ${frage.length}.`,
    };
  }
  const name = findeNamen(frage, true);
  if (name) return { ok: false, error: namensHinweis(name) };
  return { ok: true, frage };
}

/** Die App schreibt ohne Gedankenstriche und ohne Markdown. Modelle halten sich nicht immer daran. */
export function gesaeubert(antwort: string): string {
  return klartext(antwort)
    .replace(/\*+/g, "")
    .replace(/^#+\s*/gm, "")
    .replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1 bis $2")
    .replace(/\s*[\u2013\u2014]\s*/g, ", ")
    .replace(/\s+--\s+/g, ", ");
}
