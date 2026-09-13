/**
 * Rauchtest für Simulation und Bewertung. Braucht einen API-Key.
 *
 *   npm run smoke
 *
 * Führt ein kurzes Gespräch gegen eine echte Persona und bewertet es.
 * Kostet einen kleinen Betrag an API-Nutzung. Er existiert, weil die beiden
 * Modellpfade als einzige nicht durch Unit- oder Browsertests abgedeckt sind.
 */
import { closeDb, db, schema } from "../src/db";
import { eq } from "drizzle-orm";
import { hasApiKey, keyName, provider } from "../src/engine/providers";
import { runTurn } from "../src/engine/simulation";
import { evaluateSession, machineFindings, quoteIsGenuine } from "../src/engine/evaluation";

const SCENARIO = process.env.SMOKE_SCENARIO ?? "sc_genug_arbeit";

const SCRIPTED_USER_TURNS = [
  "Ganz schön voll hier. Sind Sie öfter auf dem Unternehmertag?",
  "Dachdecker also. Was ist bei Ihnen gerade das größte Thema im Betrieb?",
  "Verstehe, genug Arbeit. Was passiert denn mit Anfragen, die reinkommen und für die gerade keine Kapazität da ist?",
  "Und wie viele von den Angeboten, die Sie schreiben, bleiben unbeantwortet liegen?",
];

async function main() {
  const ai = provider();
  if (!hasApiKey()) {
    console.error(`${keyName()} fehlt. Rauchtest übersprungen.`);
    process.exitCode = 1;
    return;
  }

  // Erst klaeren, ob die eingestellten Modelle ueberhaupt existieren. Sonst
  // scheitert der Rauchtest weiter unten mit einer Meldung ueber das Gespraech,
  // obwohl es am Modellnamen liegt.
  const models = await ai.verifyModels();
  console.log(`Anbieter: ${ai.id} (${models.detail})`);
  if (!models.ok) {
    console.error("Modellnamen korrigieren, dann erneut.");
    process.exitCode = 1;
    return;
  }

  const database = db();
  const scenario = await database.query.scenarios.findFirst({
    where: eq(schema.scenarios.id, SCENARIO),
  });
  if (!scenario) throw new Error(`Szenario ${SCENARIO} nicht gefunden. Erst npm run seed.`);

  const persona = await database.query.personas.findFirst({
    where: eq(schema.personas.id, scenario.personaIds[0]),
  });
  if (!persona) throw new Error("Persona nicht gefunden.");

  console.log(`Szenario: ${scenario.title}`);
  console.log(`Figur:    ${persona.name}\n`);

  const turns: Array<{ speaker: "user" | "persona"; content: string }> = [];
  let state = persona.initialState;

  for (const message of SCRIPTED_USER_TURNS) {
    turns.push({ speaker: "user", content: message });
    console.log(`NUTZER: ${message}`);
    process.stdout.write("FIGUR:  ");

    const result = await runTurn(
      {
        personaName: persona.name,
        personaRole: persona.role,
        personaDescription: persona.shortDescription,
        stateDynamics: persona.stateDynamics ?? [],
        typicalLines: persona.typicalLines ?? [],
        scenarioSituation: scenario.situation,
        isWinnable: scenario.isWinnable,
        exitThreshold: persona.exitThreshold,
        state,
      },
      turns,
      (delta) => process.stdout.write(delta),
    );

    turns.push({ speaker: "persona", content: result.reply });
    state = result.state;
    console.log(
      `\n   [verdeckt] Interesse ${result.state.interest}, Geduld ${result.state.patience}, Skepsis ${result.state.skepticism}\n`,
    );
    if (result.endsConversation) {
      console.log("Die Figur hat das Gespräch beendet.\n");
      break;
    }
  }

  console.log("--- Maschinell gemessen ---");
  for (const finding of machineFindings(turns)) console.log(`- ${finding}`);

  const skills = await database.query.skills.findMany();
  const criteria = await database.query.evaluationCriteria.findMany();
  const targets = skills.filter((s) => scenario.targetSkills.includes(s.id));

  console.log("\n--- Bewertung ---");
  const findings = await evaluateSession(
    {
      scenarioGoal: scenario.goal,
      scenarioSituation: scenario.situation,
      targetSkills: targets.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        commonMistakes: s.commonMistakes ?? [],
        principleIds: s.principleIds ?? [],
      })),
      criteria: criteria
        .filter((c) => scenario.targetSkills.includes(c.skillId))
        .map((c) => ({
          skillId: c.skillId,
          principleId: c.principleId,
          question: c.question,
          positiveExample: c.positiveExample,
          negativeExample: c.negativeExample,
          note: c.note,
        })),
      personaEnded: false,
    },
    turns,
  );

  for (const f of findings) {
    console.log(`\n[${f.skill_id}] ${f.observation}`);
    console.log(`  Beleg: „${f.quote}"`);
    console.log(`  Nächster Schritt: ${f.next_step}`);
    console.log(`  Sicherheit: ${f.confidence}, Replay ab Beitrag: ${f.replay_from_turn ?? "keiner"}`);
  }

  // evaluateSession prueft die Belege bereits und verwirft, was nicht standhaelt.
  // Diese Zeilen pruefen also die Pruefung. Schlaegt sie an, liegt der Fehler im
  // Filter, nicht im Modell.
  const withoutQuote = findings.filter((f) => !quoteIsGenuine(f.quote, turns));
  if (withoutQuote.length) {
    console.log(
      `\nFEHLER: ${withoutQuote.length} Befund(e) mit unbelegtem Zitat sind durchgerutscht.`,
    );
    process.exitCode = 1;
  } else if (findings.length) {
    console.log("\nAlle Belege stehen wörtlich im Transkript.");
  }

  console.log(
    `\n${findings.length} Befund(e) fuer ${new Set(findings.map((f) => f.skill_id)).size} Faehigkeit(en).`,
  );
}

main()
  .then(() => closeDb())
  .catch(async (error) => {
    console.error(error);
    await closeDb().catch(() => {});
    process.exitCode = 1;
  });
