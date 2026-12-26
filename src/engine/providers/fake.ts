/**
 * Ein Anbieter, der kein Modell aufruft.
 *
 * Damit läuft der Weg einer Rückfrage im Browsertest ganz durch: Zähler, Aufruf,
 * Speichern, Anzeige. Ohne Key und ohne Kosten. Ob ein echtes Modell gut
 * antwortet, sagt er nicht. Dafür gibt es `npm run smoke` (E42).
 */
import type { Provider } from "./types";

export const FAKE_ANTWORT =
  "Testantwort ohne Modell. Hier stünde die Einschätzung der KI zu deiner Frage.";

export function fakeProvider(): Provider {
  return {
    id: "fake",
    model: "fake",
    hasCredentials: () => true,
    // Erfundene, aber plausible Zahlen, damit die Verbrauchsanzeige etwas zu zeigen hat.
    ask: async () => ({ text: FAKE_ANTWORT, usage: { input: 700, output: 90 } }),
    verifyModels: async () => ({
      ok: true,
      detail: "Fake-Anbieter. Kein Modell, keine Kosten, keine Aussage über die Qualität.",
    }),
  };
}
