/**
 * Spielt die YAML-Wissensbasis in die Datenbank ein.
 *
 *   npm run seed
 *
 * Idempotent: bestehende Eintraege werden ueberschrieben, Nutzerdaten bleiben
 * unangetastet.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { closeDb, db, schema } from "../src/db";
import { loadKnowledge } from "../src/knowledge/load";
import type { PersonaState } from "../src/db/schema";

/** Spielt alle Migrationen aus drizzle/ ein. Bereits vorhandene Tabellen sind kein Fehler. */
async function applySchema(database: ReturnType<typeof db>) {
  const dir = join(process.cwd(), "drizzle");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    const sql = readFileSync(join(dir, file), "utf8");
    for (const statement of sql.split("--> statement-breakpoint")) {
      const trimmed = statement.trim();
      if (!trimmed) continue;
      try {
        await database.execute(trimmed);
      } catch (error) {
        if (!String(error).includes("already exists")) throw error;
      }
    }
  }
}

async function main() {
  const database = db();
  await applySchema(database);

  const k = loadKnowledge();

  await database.delete(schema.sources);
  await database.insert(schema.sources).values(
    k.sources.map((s) => ({
      id: s.id,
      title: s.title,
      authors: s.authors ?? [],
      year: s.year ?? null,
      publication: s.publication ?? null,
      type: s.type ?? null,
      evidence: s.evidence,
      relevance: s.relevance ?? null,
      url: s.url ?? null,
      notes: s.notes ?? null,
    })),
  );

  await database.delete(schema.principles);
  await database.insert(schema.principles).values(
    k.principles.map((p) => ({
      id: p.id,
      statement: p.statement,
      domain: p.domain ?? null,
      evidence: p.evidence,
      sourceIds: p.source_ids ?? [],
      isMyth: p.is_myth ?? false,
      counterStatement: p.counter_statement ?? null,
      note: p.note ?? null,
    })),
  );

  await database.delete(schema.skills);
  await database.insert(schema.skills).values(
    k.skills.map((s) => ({
      id: s.id,
      name: s.name,
      layer: s.layer,
      description: s.description ?? null,
      whyItMatters: s.why_it_matters ?? null,
      dependsOn: s.depends_on ?? [],
      principleIds: s.principle_ids ?? [],
      trainedBy: s.trained_by ?? [],
      isMachineMeasurable: s.is_machine_measurable ?? false,
      mvpScored: s.mvp_scored ?? false,
      levels: s.levels ?? null,
      commonMistakes: s.common_mistakes ?? [],
      positiveIndicators: s.positive_indicators ?? [],
      negativeIndicators: s.negative_indicators ?? [],
      note: s.note ?? null,
    })),
  );

  await database.delete(schema.personas);
  await database.insert(schema.personas).values(
    k.personas.map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role ?? null,
      shortDescription: p.short_description,
      initialState: p.initial_state as unknown as PersonaState,
      stateDynamics: p.state_dynamics ?? [],
      exitThreshold: p.exit_threshold ?? 2,
      trainsSkills: p.trains_skills ?? [],
      typicalLines: p.typical_lines ?? [],
      isAssumption: p.assumption ?? false,
      assumptionNote: p.assumption_note ?? null,
      trainingNote: p.training_note ?? null,
    })),
  );

  await database.delete(schema.scenarios);
  await database.insert(schema.scenarios).values(
    k.scenarios.map((s) => ({
      id: s.id,
      world: k.world,
      title: s.title,
      situation: s.situation,
      goal: s.goal,
      targetSkills: s.target_skills,
      personaIds: s.persona_ids,
      hasBusinessGoal: s.has_business_goal,
      isWinnable: s.is_winnable,
      difficulty: s.difficulty,
      trainingNote: s.training_note ?? null,
    })),
  );

  await database.delete(schema.evaluationCriteria);
  await database.insert(schema.evaluationCriteria).values(
    k.criteria.map((c) => ({
      id: c.id,
      skillId: c.skill_id,
      principleId: c.principle_id,
      measurable: c.measurable,
      question: c.question,
      computation: c.computation ?? null,
      positiveExample: c.positive_example ?? null,
      negativeExample: c.negative_example ?? null,
      note: c.note ?? null,
    })),
  );

  await database.delete(schema.missionTemplates);
  await database.insert(schema.missionTemplates).values(
    k.missions.map((m) => ({
      id: m.id,
      level: m.level,
      title: m.title,
      skillIds: m.skill_ids,
      template: m.template,
      successCriterion: m.success_criterion,
      predictionPrompts: m.prediction_prompts,
      note: m.note ?? null,
    })),
  );

  console.log(
    [
      `Quellen:    ${k.sources.length}`,
      `Prinzipien: ${k.principles.length}`,
      `Skills:     ${k.skills.length}`,
      `Personas:   ${k.personas.length}`,
      `Szenarien:  ${k.scenarios.length}`,
      `Kriterien:  ${k.criteria.length}`,
      `Missionen:  ${k.missions.length}`,
      "",
      "Wissensbasis eingespielt.",
    ].join("\n"),
  );
}

// PGlite schreibt sein Datenverzeichnis erst beim Schliessen vollstaendig aus.
// Ohne dieses await bleibt eine beschaedigte Datenbank zurueck.
main()
  .then(() => closeDb())
  .catch(async (error) => {
    console.error(error);
    await closeDb().catch(() => {});
    process.exitCode = 1;
  });
