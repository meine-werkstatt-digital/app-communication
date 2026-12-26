/**
 * Speichern mit zweitem und drittem Versuch, für bezahlte Ergebnisse (E83).
 *
 * Eine Antwort der KI ist bezahlt, bevor sie gespeichert ist. Ein kurzer Aussetzer
 * der Datenbank soll sie nicht kosten. `schreiben` muss deshalb wiederholbar sein:
 * War der erste Versuch doch angekommen, darf der zweite nichts ändern.
 */
export async function nochmal<T>(schreiben: () => Promise<T>, pausenMs = [200, 800]): Promise<T> {
  for (const pause of pausenMs) {
    try {
      return await schreiben();
    } catch (error) {
      console.error(`[datenbank] Noch ein Versuch in ${pause} ms:`, error);
      await new Promise((r) => setTimeout(r, pause));
    }
  }
  return schreiben();
}
