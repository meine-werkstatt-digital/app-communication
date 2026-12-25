import { describe, expect, it } from "vitest";
import { evaluationContext } from "../evaluation";
import { evaluationSystem, simulationSystem } from "../prompts";
import { loadKnowledge } from "../../knowledge/load";
import type { PersonaState } from "../../db/schema";

const { scenarios, personas, skills, criteria } = loadKnowledge();
const scenario = (id: string) => scenarios.find((s) => s.id === id)!;

function figur(id: string): string {
  const s = scenario(id);
  const p = personas.find((x) => x.id === s.persona_ids[0])!;
  const state = p.initial_state as unknown as PersonaState;
  return simulationSystem({
    personaName: p.name,
    personaRole: p.role ?? null,
    personaDescription: p.short_description,
    stateDynamics: p.state_dynamics ?? [],
    typicalLines: p.typical_lines ?? [],
    scenarioTitle: s.title,
    scenarioSituation: s.situation,
    world: s.world,
    isWinnable: s.is_winnable,
    exitThreshold: p.exit_threshold ?? 2,
    initialState: state,
    state,
  });
}

function bewertung(id: string): string {
  const s = scenario(id);
  return evaluationSystem({
    scenarioGoal: s.goal,
    scenarioSituation: s.situation,
    scenarioNote: s.training_note ?? null,
    personaNote: null,
    isWinnable: s.is_winnable,
    world: s.world,
    targetSkills: [],
    criteria: [],
    machineFindings: [],
    personaEnded: false,
  });
}

describe("Prompt der Figur", () => {
  // Die Situationen sprechen den Nutzer an. Ohne Hinweis hielte die Figur
  // "Du hast einen konkreten Vorschlag gemacht" für ihren eigenen Vorschlag.
  it("sagt in jedem Szenario vor der Situation, wer mit du gemeint ist", () => {
    for (const s of scenarios) {
      const text = figur(s.id);
      const hinweis = text.indexOf('"Du" ist dort der Nutzer');
      expect(hinweis, s.id).toBeGreaterThan(-1);
      expect(hinweis, s.id).toBeLessThan(text.indexOf(s.situation.trim()));
    }
  });

  it("nennt den Satz, auf den die Situation nur anspielt", () => {
    expect(figur("sc_schicken_sie_mir_was")).toContain("Titel: Schicken Sie mir mal was");
    expect(figur("sc_genug_arbeit")).toContain("Wir haben genug Arbeit");
  });

  it("siezt geschäftlich und duzt in der Dating-Welt", () => {
    for (const s of scenarios) {
      const dating = s.world === "dating_social";
      expect(figur(s.id).includes("Du siezt den Nutzer"), s.id).toBe(!dating);
      expect(figur(s.id).includes("Ihr seid beide erwachsen und duzt euch"), s.id).toBe(dating);
    }
  });

  // Dieselbe Figur kommt in gewinnbaren und nicht gewinnbaren Szenarien vor.
  it("stellt nicht zu gewinnen über das Verhalten der Figur", () => {
    expect(figur("sc_schicken_sie_mir_was")).toContain("Das geht allem vor");
    expect(figur("sc_drei_minuten_gf")).not.toContain("nicht zu gewinnen");
  });
});

describe("Prompt der Bewertung", () => {
  it("gibt den Hinweis des Szenarios weiter", () => {
    expect(bewertung("sc_schicken_sie_mir_was")).toContain("Genau ein Klärungsversuch ist erlaubt");
  });

  it("sagt es, wenn ein Gespräch nicht zu gewinnen ist", () => {
    expect(bewertung("sc_kein_interesse")).toContain("nicht zu gewinnen");
    expect(bewertung("sc_kaffeeschlange")).not.toContain("nicht zu gewinnen");
  });

  it("schließt in der Dating-Welt aus, dass die Zusage bewertet wird", () => {
    for (const s of scenarios) {
      const erwartet = expect(bewertung(s.id).includes("keine Leistung und kein Fehler"), s.id);
      erwartet.toBe(s.world === "dating_social");
    }
  });
});

/** Wie im Auftrag: Zielskills des Szenarios, Kriterien aus der Wissensbasis. */
function auftrag(id: string, personaId?: string) {
  const s = scenario(id);
  return evaluationContext(
    {
      goal: s.goal,
      situation: s.situation,
      trainingNote: s.training_note ?? null,
      isWinnable: s.is_winnable,
      world: s.world,
    },
    personas.find((p) => p.id === personaId)?.training_note ?? null,
    skills
      .filter((k) => s.target_skills.includes(k.id))
      .map((k) => ({
        id: k.id,
        name: k.name,
        description: k.description ?? null,
        commonMistakes: k.common_mistakes ?? [],
        principleIds: k.principle_ids ?? [],
        mvpScored: k.mvp_scored ?? false,
      })),
    criteria.map((c) => ({
      skillId: c.skill_id,
      principleId: c.principle_id,
      question: c.question,
      positiveExample: c.positive_example ?? null,
      negativeExample: c.negative_example ?? null,
      note: c.note ?? null,
    })),
    false,
  );
}

describe("Auftrag an die Bewertung (E73)", () => {
  it("lässt Fähigkeiten weg, die nicht bewertet werden", () => {
    const ctx = auftrag("sc_gruppe_dazustossen");
    expect(ctx.targetSkills.map((s) => s.id)).toEqual(["M1"]);
    const text = evaluationSystem({ ...ctx, machineFindings: [] });
    expect(text).not.toContain("Ambiguitätstoleranz");
    expect(text).not.toContain("Rahmen lesen");
  });

  // In der Kaffeeschlange kann eine Figur stehen, die nicht zu gewinnen ist.
  it("kennt den Hinweis der Figur, die gerade gespielt wurde", () => {
    const text = (persona: string) =>
      evaluationSystem({ ...auftrag("sc_kaffeeschlange", persona), machineFindings: [] });
    expect(text("per_hoeflich_desinteressiert")).toContain("Zur Figur, die der Nutzer nicht kennt: Nicht gewinnbar.");
    expect(text("per_tischler_skeptisch")).not.toContain("Zur Figur");
  });

  it("hat in jedem Szenario für jede bewertete Fähigkeit ein Kriterium", () => {
    for (const s of scenarios) {
      const ctx = auftrag(s.id);
      expect(ctx.targetSkills.length, s.id).toBeGreaterThan(0);
      for (const k of ctx.targetSkills) {
        expect(ctx.criteria.some((c) => c.skillId === k.id), `${s.id} ${k.id}`).toBe(true);
      }
    }
  });
});
