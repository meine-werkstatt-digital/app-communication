/**
 * Ein Anbieter, der kein Modell aufruft.
 *
 * Warum das hier drin ist und nicht nur in den Tests:
 *
 * Der Weg Gespraechszug -> verdeckter Zustand -> Ausstieg der Figur ->
 * Bewertung -> Belegpruefung war bisher der einzige Teil der App, der nie
 * vollstaendig durchgelaufen ist. Alles andere ist durch Unit- und
 * Browsertests abgedeckt, dieser Weg brauchte einen API-Key. Genau dort sitzt
 * aber die meiste Verdrahtung: Stromfilter, Zustandsuebernahme,
 * Schwellenwertpruefung, Auftragsverwaltung, Belegfilter.
 *
 * Mit diesem Anbieter laeuft der ganze Weg im Browsertest durch, ohne Key und
 * ohne Kosten. Was er NICHT ersetzt: die Frage, ob ein echtes Modell den
 * Zustand ehrlich fallen laesst. Das bleibt `npm run smoke` und bleibt das
 * Go/No-Go (E42).
 *
 * Er ist deshalb absichtlich stumpf: feste Saetze, fester Zustandsverfall.
 * Er soll die Verdrahtung pruefen, nicht ein Modell imitieren.
 */
import { STATE_TAG_CLOSE, STATE_TAG_OPEN } from "../prompts";
import type { Provider, ProviderTurn } from "./types";

/** Nur mit diesem Wert schaltet er sich ein. Nie als Rueckfalloption. */
export const FAKE_PROVIDER_ID = "fake";

const REPLIES = [
  "Ja, ganz schön was los. Ich bin eigentlich nur wegen der Vorträge hier.",
  "Dachdecker, dritte Generation. Läuft, ehrlich gesagt haben wir mehr Arbeit als Leute.",
  "Anfragen? Die schreib ich abends auf einen Zettel. Manche ruf ich zurück, manche nicht.",
  "Puh. Ein Drittel bleibt liegen, schätze ich. Aber mir fehlt die Zeit, nicht die Software.",
  "Ich muss dann mal weiter, da drüben wartet jemand auf mich. Alles Gute Ihnen.",
];

export const FAKE_ALTERNATIVE =
  "Sie klingen ziemlich ausgelastet. Was bleibt bei Ihnen dadurch liegen?";

/**
 * Der Zustand faellt in jedem Zug. Nicht weil das realistisch waere, sondern
 * damit der Test den Ausstieg sicher erreicht und die Schwellenwertlogik
 * wirklich anschlaegt.
 */
function stateFor(turnNumber: number) {
  const fall = (start: number) => Math.max(0, start - turnNumber * 2);
  return {
    openness: fall(7),
    mood: fall(7),
    talkativeness: fall(6),
    dominance: 5,
    extraversion: 5,
    time_pressure: Math.min(10, 3 + turnNumber * 2),
    interest: fall(6),
    business_relevance: fall(5),
    warmth: fall(6),
    skepticism: Math.min(10, 4 + turnNumber),
    patience: fall(6),
    ends_conversation: turnNumber >= REPLIES.length - 1,
  };
}

/**
 * Baut eine Bewertung, deren Belege garantiert woertlich im Transkript stehen.
 * Damit prueft der Test den Belegfilter von der richtigen Seite: er darf nicht
 * verwerfen, was echt ist.
 */
function findingsFor(system: string, prompt: string) {
  // Belege woertlich aus dem Transkript, das im Prompt steht.
  const userLines = prompt
    .split("\n")
    .filter((line) => line.includes("NUTZER:"))
    .map((line) => line.slice(line.indexOf("NUTZER:") + "NUTZER:".length).trim())
    .filter(Boolean);

  // Die Faehigkeiten stehen im Systemprompt als "## <id> <Name>". Wird hier
  // die falsche ID geliefert, filtert evaluateSession den Befund weg, und der
  // Browsertest bemerkt genau das.
  const skillIds = Array.from(system.matchAll(/^## (\S+) /gm), (m) => m[1]);

  return {
    findings: userLines.slice(0, 2).map((quote, i) => ({
      skill_id: skillIds[i] ?? skillIds[0] ?? "unbekannt",
      principle_id: "P1",
      observation:
        "Testantwort ohne Modell. Diese Bewertung stammt vom Fake-Anbieter und sagt nichts über das Gespräch aus.",
      quote,
      next_step: "Den Rauchtest gegen die echte API laufen lassen.",
      alternative: FAKE_ALTERNATIVE,
      confidence: "low" as const,
      score: 5,
      replay_from_turn: i === 0 ? 0 : null,
    })),
  };
}

export function fakeProvider(): Provider {
  return {
    id: "fake",
    simulationModel: "fake-simulation",
    evaluationModel: "fake-evaluation",
    hasCredentials: () => true,

    async streamTurn({ history, onText, onUsage }) {
      const turnNumber = history.filter((t: ProviderTurn) => t.role === "user").length - 1;
      const reply = REPLIES[Math.min(Math.max(turnNumber, 0), REPLIES.length - 1)];

      // In Stuecken ausgeben, damit der Stromfilter wirklich gepruefte Arbeit
      // hat und nicht einen einzigen Block durchreicht.
      for (const piece of reply.match(/.{1,12}/g) ?? [reply]) {
        onText(piece);
        await new Promise((r) => setTimeout(r, 5));
      }

      const state = `\n${STATE_TAG_OPEN}${JSON.stringify(stateFor(Math.max(turnNumber, 0)))}${STATE_TAG_CLOSE}`;
      onText(state);
      // Erfundene, aber plausible Zahlen, damit die Verbrauchsanzeige im
      // Browsertest wirklich etwas anzuzeigen hat.
      onUsage?.({ input: 400 + history.length * 120, output: 60 });
      return reply + state;
    },

    async evaluate({ system, prompt, schema, onUsage }) {
      // Auch hier durch das Zod-Schema, damit der Test dieselbe Pruefung
      // durchlaeuft wie der Ernstfall.
      onUsage?.({ input: 2200, output: 350 });
      return schema.parse(findingsFor(system, prompt));
    },

    async verifyModels() {
      return {
        ok: true,
        detail: "Fake-Anbieter. Kein Modell, keine Kosten, keine Aussage über die Qualität.",
      };
    },
  };
}
