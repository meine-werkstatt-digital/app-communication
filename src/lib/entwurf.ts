/**
 * Angefangene Texte, die ein Wegtippen oder Neuladen überstehen (E55).
 *
 * Sie liegen nur in diesem Browser-Tab und sind mit ihm weg. Auf den Server
 * kommt nichts, bevor gespeichert oder gesendet wird.
 */
const PREFIX = "entwurf:";

export function readDraft<T>(key: string): T | null {
  try {
    return JSON.parse(sessionStorage.getItem(PREFIX + key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

/** `null` löscht den Entwurf. */
export function writeDraft(key: string, value: unknown): void {
  try {
    if (value === null) sessionStorage.removeItem(PREFIX + key);
    else sessionStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Gesperrter Speicher: dann ohne Entwurf, wie bisher.
  }
}

export function clearDrafts(): void {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(PREFIX)) sessionStorage.removeItem(key);
    }
  } catch {
    // siehe oben
  }
}
