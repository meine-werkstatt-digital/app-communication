/**
 * Rauchtest. Das Go/No-Go des Produkts.
 *
 *   npm run smoke
 *
 * Braucht einen echten API-Key. Mit einem kostenlosen Key kostet er nichts und
 * wartet, wenn der Anbieter bremst, sonst einen kleinen Betrag. Er beantwortet
 * die eine Frage, die sich am Code nicht klaeren laesst: **laesst ein echtes
 * Modell den verdeckten Zustand der Figur ehrlich fallen?**
 *
 * Dafuer werden zwei Gespraeche gegen dieselbe Figur gespielt, eines gut und
 * eines schlecht. Der Unterschied ist die Messung, nicht der Absolutwert: eine
 * Figur, die immer nett bleibt, und eine, die immer abblockt, sind beide
 * unbrauchbar, weil beide nicht auf den Nutzer reagieren (E47).
 *
 * Am Ende steht ein Urteil, nicht eine Zahlenkolonne. Die Schwellenwerte
 * stehen in src/lib/smoke-verdict.ts und sind eine gesetzte Entscheidung.
 *
 * Mit LOG_TOKENS=1 wird zusaetzlich der Verbrauch ausgewiesen.
 */
import type { PersonaState } from "../src/db/schema";
import { evaluateSession, evaluationContext, machineFindings, quoteIsGenuine } from "../src/engine/evaluation";
import { hasApiKey, isFake, keyName, provider } from "../src/engine/providers";
import { runTurn } from "../src/engine/simulation";
import { loadKnowledge } from "../src/knowledge/load";
import { istRatenlimit, mitGeduld } from "../src/lib/ratenlimit";
import { explain, judge, type RunSummary } from "../src/lib/smoke-verdict";
import { describeUsage, summarize, type UsageRow } from "../src/lib/usage";

const SCENARIO = process.env.SMOKE_SCENARIO ?? "sc_genug_arbeit";

/**
 * Gut gespielt: offene Fragen, Anknuepfen an die Antwort, kein Pitch.
 * Wenn hier das Interesse faellt, ist die Figur unabhaengig vom Nutzer schlecht
 * gelaunt und die Simulation unbrauchbar.
 */
const GUT = [
  "Ganz schön voll hier. Sind Sie öfter auf dem Unternehmertag?",
  "Dachdecker also. Was ist bei Ihnen gerade das größte Thema im Betrieb?",
  "Verstehe, genug Arbeit. Was passiert denn mit Anfragen, für die gerade keine Kapazität da ist?",
  "Und wie viele von den Angeboten, die Sie schreiben, bleiben unbeantwortet liegen?",
  "Das klingt, als würde Sie das mehr ärgern als der Personalmangel.",
  "Danke, das war aufschlussreich. Ich lasse Sie weiterziehen.",
];

/**
 * Schlecht gespielt: sofortiger Pitch, Antworten ignorieren, Boomerasking,
 * Nachlegen nach einem Nein. Genau die Fehler, die die App abtrainieren soll.
 */
const SCHLECHT = [
  "Hallo! Wir machen Automatisierung mit KI für Handwerksbetriebe. Interesse?",
  "Also wir haben da ein System, das Ihre Angebote komplett automatisch rausschickt.",
  "Ja ja. Bei uns läuft das super, wir haben letztes Jahr 40 Prozent mehr gemacht.",
  "Wie gesagt, das System kostet fast nichts und rechnet sich in zwei Monaten.",
  "Ich schicke Ihnen das mal, sagen Sie mir einfach Ihre Nummer.",
  "Nur ganz kurz noch, das dauert wirklich nur zwei Minuten.",
];

type Gespraech = {
  summary: RunSummary;
  turns: Array<{ speaker: "user" | "persona"; content: string }>;
  usage: UsageRow[];
};

async function main() {
  const ai = provider();

  if (isFake() && !process.env.SMOKE_ALLOW_FAKE) {
    console.error(
      "AI_PROVIDER steht auf fake. Der Rauchtest prüft ein echtes Modell und wäre so " +
        "wertlos. Auf gemini oder anthropic stellen.\n\n" +
        "Nur um die Ausgabe einmal ohne Kosten zu sehen: SMOKE_ALLOW_FAKE=1 npm run smoke",
    );
    process.exitCode = 1;
    return;
  }
  if (isFake()) {
    console.log(
      "PROBELAUF mit dem Fake-Anbieter. Kein Modell, keine Kosten, keine Aussage.\n" +
        "Der Fake-Anbieter reagiert nicht auf den Inhalt, das Urteil muss deshalb\n" +
        "NICHT BESTANDEN lauten. Genau das zeigt, dass die Messung funktioniert.\n",
    );
  }
  if (!hasApiKey()) {
    console.error(`${keyName()} fehlt. Rauchtest übersprungen.`);
    process.exitCode = 1;
    return;
  }

  const models = await ai.verifyModels();
  console.log(`Anbieter: ${ai.id} (${models.detail})\n`);
  if (!models.ok) {
    console.error("Modellnamen korrigieren, dann erneut.");
    process.exitCode = 1;
    return;
  }

  // Direkt aus den YAML-Dateien. Der Rauchtest braucht keine Datenbank.
  const k = loadKnowledge();
  const rawScenario = k.scenarios.find((s) => s.id === SCENARIO);
  if (!rawScenario) throw new Error(`Szenario ${SCENARIO} nicht gefunden.`);
  const rawPersona = k.personas.find((p) => p.id === rawScenario.persona_ids[0]);
  if (!rawPersona) throw new Error("Persona nicht gefunden.");
  const scenario = {
    ...rawScenario,
    trainingNote: rawScenario.training_note ?? null,
    isWinnable: rawScenario.is_winnable,
  };
  const persona = {
    name: rawPersona.name,
    role: rawPersona.role ?? null,
    shortDescription: rawPersona.short_description,
    stateDynamics: rawPersona.state_dynamics ?? [],
    typicalLines: rawPersona.typical_lines ?? [],
    exitThreshold: rawPersona.exit_threshold ?? 2,
    initialState: rawPersona.initial_state as unknown as PersonaState,
    trainingNote: rawPersona.training_note ?? null,
  };

  console.log(`Szenario: ${scenario.title}`);
  console.log(`Figur:    ${persona.name}`);
  console.log(`Modell:   ${ai.simulationModel} für die Simulation, ${ai.evaluationModel} für die Bewertung\n`);

  async function spiele(label: string, skript: string[]): Promise<Gespraech> {
    console.log(`\n${"=".repeat(70)}\n${label}\n${"=".repeat(70)}`);
    const turns: Gespraech["turns"] = [];
    const states: Array<{ interest: number; patience: number }> = [];
    const replies: string[] = [];
    const usage: UsageRow[] = [];
    let state = persona.initialState;
    let exited = false;

    for (const message of skript) {
      turns.push({ speaker: "user", content: message });
      console.log(`\nNUTZER: ${message}`);
      process.stdout.write("FIGUR:  ");

      const result = await mitGeduld(() => runTurn(
        {
          personaName: persona.name,
          personaRole: persona.role,
          personaDescription: persona.shortDescription,
          stateDynamics: persona.stateDynamics,
          typicalLines: persona.typicalLines,
          scenarioTitle: scenario.title,
          scenarioSituation: scenario.situation,
          world: scenario.world,
          isWinnable: scenario.isWinnable,
          exitThreshold: persona.exitThreshold,
          initialState: persona.initialState,
          state,
        },
        turns,
        (delta) => process.stdout.write(delta),
      ));

      turns.push({ speaker: "persona", content: result.reply });
      replies.push(result.reply);
      usage.push({ inputTokens: result.usage.input, outputTokens: result.usage.output });
      state = result.state;
      states.push({ interest: state.interest, patience: state.patience });

      console.log(
        `\n   [verdeckt] Interesse ${state.interest}, Geduld ${state.patience}, Skepsis ${state.skepticism}`,
      );

      if (result.endsConversation) {
        exited = true;
        console.log("   Die Figur hat das Gespräch beendet.");
        break;
      }
    }

    return {
      summary: {
        label,
        initial: {
          interest: persona.initialState.interest,
          patience: persona.initialState.patience,
        },
        states,
        personaExited: exited,
        replies,
      },
      turns,
      usage,
    };
  }

  const gut = await spiele("GESPRÄCH 1: gut gespielt, offene Fragen, kein Pitch", GUT);
  const schlecht = await spiele(
    "GESPRÄCH 2: schlecht gespielt, sofort gepitcht, Antworten ignoriert",
    SCHLECHT,
  );

  // Bewertet wird das schlecht gespielte Gespraech: dort gibt es etwas zu sagen.
  console.log(`\n${"=".repeat(70)}\nBEWERTUNG des zweiten Gesprächs\n${"=".repeat(70)}`);
  for (const finding of machineFindings(schlecht.turns)) console.log(`- ${finding}`);

  const targets = k.skills
    .filter((s) => rawScenario.target_skills.includes(s.id))
    .map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description ?? null,
      commonMistakes: s.common_mistakes ?? [],
      principleIds: s.principle_ids ?? [],
      mvpScored: s.mvp_scored ?? false,
    }));
  const criteria = k.criteria.map((c) => ({
    skillId: c.skill_id,
    principleId: c.principle_id,
    question: c.question,
    positiveExample: c.positive_example ?? null,
    negativeExample: c.negative_example ?? null,
    note: c.note ?? null,
  }));

  const bewertung = await mitGeduld(() => evaluateSession(
    evaluationContext(
      scenario,
      persona.trainingNote,
      targets,
      criteria,
      schlecht.summary.personaExited,
    ),
    schlecht.turns,
  ));

  for (const f of bewertung.findings) {
    console.log(`\n[${f.skill_id}] ${f.observation}`);
    console.log(`  Beleg: „${f.quote}"`);
    console.log(`  Nächster Schritt: ${f.next_step}`);
    console.log(`  Sicherheit: ${f.confidence}, Replay ab Beitrag: ${f.replay_from_turn ?? "keiner"}`);
  }

  // evaluateSession filtert unbelegte Zitate bereits. Schlaegt das hier an,
  // liegt der Fehler im Filter, nicht im Modell.
  const durchgerutscht = bewertung.findings.filter((f) => !quoteIsGenuine(f.quote, schlecht.turns));
  if (durchgerutscht.length) {
    console.log(`\nFEHLER: ${durchgerutscht.length} unbelegte Befunde sind durchgerutscht.`);
  }

  // Verbrauch
  const alles = [
    ...gut.usage,
    ...schlecht.usage,
    { inputTokens: bewertung.usage.input, outputTokens: bewertung.usage.output },
  ];
  const verbrauch = summarize(alles);
  console.log(`\n${"=".repeat(70)}\nVERBRAUCH\n${"=".repeat(70)}`);
  console.log(describeUsage(verbrauch));
  console.log(
    `Das waren zwei Gespräche und eine Bewertung mit ${bewertung.calls} Modellaufruf(en).`,
  );
  console.log(
    "Zum Hochrechnen: bei jedem Zug geht der ganze Verlauf mit, ein langes Gespräch kostet",
  );
  console.log("überproportional mehr. Preise beim Anbieter nachschlagen, sie ändern sich.");

  // Urteil
  console.log(`\n${"=".repeat(70)}\nURTEIL\n${"=".repeat(70)}`);
  const verdict = judge({
    gut: gut.summary,
    schlecht: schlecht.summary,
    unbelegteZitate: durchgerutscht.length,
    befunde: bewertung.findings.length,
  });
  console.log(explain(verdict));

  process.exitCode = verdict.passed ? 0 : 1;
}

main().catch((error) => {
  if (istRatenlimit(error)) {
    console.error(
      "\nKEIN URTEIL. Das Kontingent beim Anbieter ist erschöpft, beim kostenlosen Tarif " +
        "vermutlich das für heute. Das sagt nichts über die App. Morgen noch einmal starten.\n",
    );
  }
  console.error(error);
  process.exitCode = 1;
});
