/**
 * Liest die YAML-Wissensbasis aus knowledge/.
 * Wird vom Seed-Skript und beim Build der Offline-Seite benutzt, nicht zur
 * Laufzeit der App.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import type { DialogSteps } from "../engine/dialog";

const DIR = join(process.cwd(), "knowledge");

function read<T>(file: string): T {
  return parse(readFileSync(join(DIR, file), "utf8")) as T;
}

export type RawSource = {
  id: string;
  title: string;
  authors?: string[];
  year?: number;
  publication?: string;
  type?: string;
  evidence: string;
  relevance?: number;
  url?: string;
  notes?: string;
};

export type RawPrinciple = {
  id: string;
  statement: string;
  domain?: string;
  evidence: string;
  source_ids?: string[];
  is_myth?: boolean;
  counter_statement?: string;
  note?: string;
};

export type RawSkill = {
  id: string;
  name: string;
  layer: string;
  description?: string;
  why_it_matters?: string;
  depends_on?: string[];
  principle_ids?: string[];
  trained_by?: string[];
  is_machine_measurable?: boolean;
  mvp_scored?: boolean;
  levels?: Record<string, string>;
  common_mistakes?: string[];
  positive_indicators?: string[];
  negative_indicators?: string[];
  note?: string;
};

export type RawPersona = {
  id: string;
  name: string;
  role?: string;
  short_description: string;
  initial_state: Record<string, number>;
  state_dynamics?: string[];
  exit_threshold?: number;
  trains_skills?: string[];
  typical_lines?: string[];
  assumption?: boolean;
  assumption_note?: string;
  training_note?: string;
};

export type RawScenario = {
  id: string;
  title: string;
  situation: string;
  goal: string;
  target_skills: string[];
  persona_ids: string[];
  has_business_goal: boolean;
  is_winnable: boolean;
  difficulty: number;
  training_note?: string;
};

export type RawCriterion = {
  id: string;
  skill_id: string;
  principle_id: string;
  measurable: string;
  question: string;
  computation?: string;
  positive_example?: string;
  negative_example?: string;
  note?: string;
};

export type RawWarmup = {
  id: string;
  title: string;
  duration_seconds: number;
  skill_ids: string[];
  principle_id: string;
  instruction: string;
  why: string;
};

export type RawMission = {
  id: string;
  level: number;
  title: string;
  skill_ids: string[];
  template: string;
  success_criterion: string;
  prediction_prompts: string[];
  note?: string;
};

/**
 * Liest alle Szenariendateien. Jede Datei ist eine Trainingswelt, damit die
 * Welten getrennt bearbeitet werden koennen und nicht in einer Datei
 * zusammenwachsen.
 */
function loadScenarios(): Array<RawScenario & { world: string }> {
  const files = readdirSync(DIR)
    .filter((f) => f.startsWith("scenarios") && f.endsWith(".yaml"))
    .sort();
  return files.flatMap((file) => {
    const data = read<{ world: string; scenarios: RawScenario[] }>(file);
    return data.scenarios.map((s) => ({ ...s, world: data.world }));
  });
}

export type RawDialog = { scenario: string; persona: string; steps: DialogSteps };

/** Die vorbereiteten Gespräche: eine Datei je Szenario, darin eines je Figur. */
function loadDialogs(): RawDialog[] {
  return readdirSync(join(DIR, "dialoge"))
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .flatMap((file) => {
      const data = read<{ scenario: string; dialogs: Array<Omit<RawDialog, "scenario">> }>(
        join("dialoge", file),
      );
      return data.dialogs.map((d) => ({ ...d, scenario: data.scenario }));
    });
}

export function loadKnowledge() {
  return {
    sources: read<RawSource[]>("sources.yaml"),
    principles: read<RawPrinciple[]>("principles.yaml"),
    skills: read<RawSkill[]>("skills.yaml"),
    personas: read<RawPersona[]>("personas.yaml"),
    scenarios: loadScenarios(),
    criteria: read<RawCriterion[]>("evaluation-criteria.yaml"),
    missions: read<RawMission[]>("missions.yaml"),
    warmups: read<RawWarmup[]>("warmups.yaml"),
    dialogs: loadDialogs(),
  };
}
