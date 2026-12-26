/**
 * Übersetzt einen Fehler in einen Satz, mit dem der Nutzer etwas anfangen kann.
 * Der Stacktrace bleibt im Log.
 */
import { DrizzleQueryError } from "drizzle-orm";
import { istRatenlimit } from "./ratenlimit";

export function userMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  // Als Erstes: die Meldung enthält die ganze Abfrage samt Werten, also auch den
  // Wortlaut (E63). Ein batch reicht den Fehler von D1 dagegen unverpackt durch.
  if (error instanceof DrizzleQueryError || /^Failed query|D1_ERROR|SQLITE_/.test(raw)) {
    return "Die Datenbank hat nicht mitgespielt, es wurde nichts gespeichert. Gleich noch einmal versuchen.";
  }
  if (/abort|timeout|timed out/i.test(raw)) {
    return "Der KI-Anbieter antwortet nicht. Gleich noch einmal versuchen.";
  }
  if (/API[-_ ]?[Kk]ey|GEMINI_API_KEY/.test(raw)) {
    return "Der API-Key fehlt oder wird abgelehnt. Konfiguration prüfen, dann erneut.";
  }
  if (istRatenlimit(raw)) {
    return "Das kostenlose Kontingent bei Google ist gerade erschöpft. Später erneut versuchen.";
  }
  if (/\b50[0234]\b|UNAVAILABLE|overloaded/i.test(raw)) {
    return "Der KI-Anbieter ist gerade überlastet oder gestört. In ein paar Minuten noch einmal versuchen.";
  }
  if (/fetch failed|ECONN|ENOTFOUND|ETIMEDOUT|terminated|socket/i.test(raw)) {
    return "Der KI-Anbieter ist gerade nicht erreichbar. Gleich noch einmal versuchen.";
  }
  if (/zurückgehalten|unvollständig|Leere Antwort/i.test(raw)) {
    return "Darauf kam keine brauchbare Antwort. Formuliere die Frage anders.";
  }
  if (/not found|is not available|unbekanntes Modell/i.test(raw)) {
    return "Das eingestellte Modell gibt es beim Anbieter nicht mehr. npm run check sagt, welche es gibt.";
  }
  return `Die Rückfrage ist gescheitert: ${scrub(raw)}`;
}

/**
 * Entfernt aus einer unbekannten Fehlermeldung, was nicht in den Browser gehört:
 * Verbindungszeichenfolgen, Adressen mit Zugangsdaten und Schlüssel. Der Rest wird
 * durchgereicht, eine verschluckte Meldung kostet bei der Fehlersuche mehr.
 */
export function scrub(text: string): string {
  return text
    .replace(/[a-z+]+:\/\/[^\s]*@[^\s]*/gi, "[Verbindung]")
    .replace(/\b(postgres|postgresql|mysql|redis|mongodb):\/\/\S+/gi, "[Verbindung]")
    .replace(/\bhttps?:\/\/\S*[?&](key|token|secret|api[_-]?key)=\S+/gi, "[Adresse]")
    .replace(/\b(AIza[\w-]{10,}|sk-[\w-]{10,})\b/g, "[Schlüssel]")
    .slice(0, 500);
}
