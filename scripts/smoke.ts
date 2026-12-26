/**
 * Rauchtest der Rückfrage mit dem echten Modell.
 *
 *   npm run smoke
 *
 * Braucht einen GEMINI_API_KEY und stellt drei Fragen. Bricht mit Exitcode 1 ab, wenn
 * eine Antwort fehlt, zu lang ist oder nicht deutsch aussieht. Ob sie gut ist, liest du
 * selbst: Die Antworten stehen in der Ausgabe. Das Training braucht diesen Test nicht,
 * es läuft ohne KI (E89, E90).
 *
 * Probelauf ohne Modell: SMOKE_ALLOW_FAKE=1 npm run smoke
 */
import { auftakt, offenerSchritt, verlauf, zuege } from "../src/engine/dialog";
import { rueckfragePrompt, rueckfrageSystem } from "../src/engine/prompts";
import { hasApiKey, isFake, provider } from "../src/engine/providers";
import { loadKnowledge } from "../src/knowledge/load";
import { gesaeubert } from "../src/lib/frage";
import { mitGeduld } from "../src/lib/ratenlimit";
import { describeUsage, summarize, type UsageRow } from "../src/lib/usage";

/** Mehr als das ist keine kurze Antwort mehr. Verlangt sind fünf kurze Sätze. */
const MAX_ZEICHEN = 1200;

const FRAGEN = [
  { szenario: "sc_genug_arbeit", weg: 0, frage: "Was könnte ich hier sagen?" },
  { szenario: "sc_genug_arbeit", weg: 1, frage: "Warum funktioniert diese Formulierung?" },
  { szenario: "sc_ds_absage_auf_vorschlag", weg: 0, frage: "Soll ich noch einmal nachhaken?" },
];

/** Der Anfang eines Gesprächs, immer mit der stärksten Antwort. */
function starkerWeg(steps: Parameters<typeof offenerSchritt>[0], laenge: number): string[] {
  const weg: string[] = [];
  while (weg.length < laenge) {
    const stark = offenerSchritt(steps, weg)?.options.find((o) => o.effect === "strong");
    if (!stark) break;
    weg.push(stark.id);
  }
  return weg;
}

async function main() {
  if (isFake() && !process.env.SMOKE_ALLOW_FAKE) {
    console.error(
      "AI_PROVIDER steht auf fake. Der Rauchtest prüft ein echtes Modell und wäre so wertlos.\n" +
        "Nur um die Ausgabe einmal zu sehen: SMOKE_ALLOW_FAKE=1 npm run smoke",
    );
    return false;
  }
  if (!hasApiKey()) {
    console.error("GEMINI_API_KEY fehlt. Rauchtest übersprungen.");
    return false;
  }
  const ki = provider();
  const modelle = await ki.verifyModels();
  console.log(`Modell: ${ki.model} (${modelle.detail})`);
  if (!modelle.ok) return false;

  const k = loadKnowledge();
  const verbrauch: UsageRow[] = [];
  let bestanden = true;

  for (const { szenario, weg: laenge, frage } of FRAGEN) {
    const s = k.scenarios.find((x) => x.id === szenario);
    const d = k.dialogs.find((x) => x.scenario === szenario);
    const p = k.personas.find((x) => x.id === d?.persona);
    if (!s || !d || !p) throw new Error(`${szenario} fehlt in der Wissensbasis.`);
    const weg = starkerWeg(d.steps, laenge);
    const zug = zuege(d.steps, weg)?.at(-1);
    const step = zug?.step ?? offenerSchritt(d.steps, weg);
    if (!step) throw new Error(`${szenario} hat keinen offenen Schritt.`);

    const start = Date.now();
    const { text, usage } = await mitGeduld(() =>
      ki.ask({
        system: rueckfrageSystem(s.world),
        prompt: rueckfragePrompt({
          world: s.world,
          scenarioTitle: s.title,
          situation: s.situation,
          goal: s.goal,
          personaName: p.name,
          personaDescription: p.short_description,
          verlauf: [...verlauf(d.steps, weg), ...(zug ? [] : auftakt(d.steps, weg))],
          step,
          gewaehlt: zug?.option.text ?? null,
          frage,
        }),
      }),
    );
    const antwort = gesaeubert(text);
    verbrauch.push({ inputTokens: usage.input, outputTokens: usage.output });

    const deutsch = /\b(der|die|das|du|und|ist|nicht|ein)\b/i.test(antwort);
    const problem = !deutsch
      ? "sieht nicht deutsch aus"
      : antwort.length > MAX_ZEICHEN
        ? `zu lang, ${antwort.length} Zeichen`
        : null;
    if (problem) bestanden = false;
    console.log(`\n${s.title}\nFRAGE:   ${frage}\nANTWORT: ${antwort}`);
    console.log(
      `${problem ? `PROBLEM: ${problem}` : "ok"}, ${((Date.now() - start) / 1000).toFixed(1).replace(".", ",")} Sekunden`,
    );
  }

  console.log(`\n${describeUsage(summarize(verbrauch))}`);
  console.log(
    isFake()
      ? "\nProbelauf ohne Modell. Er sagt nichts über die Qualität."
      : bestanden
        ? "\nBESTANDEN. Lies die Antworten trotzdem einmal durch."
        : "\nNICHT BESTANDEN. Anderes Modell in GEMINI_MODEL versuchen.",
  );
  return bestanden;
}

main()
  .then((ok) => {
    process.exitCode = ok ? 0 : 1;
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
