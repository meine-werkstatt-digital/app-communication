/**
 * Legt die Tabellen an und spielt die YAML-Wissensbasis ein.
 *
 *   npm run seed                lokale Datenbank
 *   npm run seed -- --remote    Datenbank bei Cloudflare (macht npm run deploy)
 *
 * Idempotent: bestehende Eintraege werden überschrieben, Nutzerdaten bleiben
 * unangetastet.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getTableColumns, getTableName } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import * as schema from "../src/db/schema";
import type { PersonaState } from "../src/db/schema";
import { loadKnowledge } from "../src/knowledge/load";
import { DATABASE, run } from "./wrangler";

const quote = (value: unknown): string =>
  value === null || value === undefined
    ? "NULL"
    : typeof value === "number"
      ? String(value)
      : `'${String(value).replaceAll("'", "''")}'`;

/** Tabelle leeren und neu füllen, eine Anweisung je Zeile. */
function rows<T extends SQLiteTable>(table: T, values: Array<T["$inferInsert"]>): string[] {
  const name = getTableName(table);
  const columns = Object.entries(getTableColumns(table));
  return [
    `DELETE FROM ${name};`,
    ...values.map((row) => {
      const cells = columns.map(([key, column]) => {
        const value = (row as Record<string, unknown>)[key];
        return quote(value === null || value === undefined ? null : column.mapToDriverValue(value));
      });
      return `INSERT INTO ${name} (${columns.map(([, c]) => c.name).join(", ")}) VALUES (${cells.join(", ")});`;
    }),
  ];
}

function main() {
  const target = process.argv.includes("--remote") ? "--remote" : "--local";
  const k = loadKnowledge();
  const statements = [
    ...rows(schema.sources, 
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
    ),

    ...rows(schema.principles, 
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
    ),

    ...rows(schema.skills, 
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
    ),

    ...rows(schema.personas, 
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
    ),

    ...rows(schema.scenarios, 
      k.scenarios.map((s) => ({
        id: s.id,
        world: s.world,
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
    ),

    ...rows(schema.evaluationCriteria, 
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
    ),

    ...rows(schema.missionTemplates, 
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
    ),

    ...rows(schema.warmups, 
      k.warmups.map((w) => ({
        id: w.id,
        title: w.title,
        durationSeconds: w.duration_seconds,
        skillIds: w.skill_ids,
        principleId: w.principle_id,
        instruction: w.instruction,
        why: w.why,
      })),
    ),

    ...rows(schema.dialogs,
      k.dialogs.map((d) => ({
        id: schema.dialogId(d.scenario, d.persona),
        scenarioId: d.scenario,
        personaId: d.persona,
        steps: d.steps,
      })),
    ),
  ];

  // wrangler führt Buch darüber, was schon angewandt wurde. Ein zweiter Lauf ist
  // damit ein No-op statt eines Fehlers.
  run(["d1", "migrations", "apply", DATABASE, target]);

  const dir = mkdtempSync(join(tmpdir(), "wissensbasis-"));
  try {
    const file = join(dir, "wissensbasis.sql");
    writeFileSync(file, statements.join("\n"));
    run(["d1", "execute", DATABASE, target, "--file", file, "--yes"], { still: true });
  } finally {
    rmSync(dir, { recursive: true });
  }

  console.log(
    [
      `Quellen:    ${k.sources.length}`,
      `Prinzipien: ${k.principles.length}`,
      `Skills:     ${k.skills.length}`,
      `Personas:   ${k.personas.length}`,
      `Szenarien:  ${k.scenarios.length}`,
      `Kriterien:  ${k.criteria.length}`,
      `Missionen:  ${k.missions.length}`,
      `Warmups:    ${k.warmups.length}`,
      `Dialoge:    ${k.dialogs.length}`,
      "",
      "Wissensbasis eingespielt.",
    ].join("\n"),
  );
}

main();
