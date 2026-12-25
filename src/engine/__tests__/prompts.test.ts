import { describe, expect, it } from "vitest";
import { evaluationSystem, simulationSystem } from "../prompts";
import { loadKnowledge } from "../../knowledge/load";
import type { PersonaState } from "../../db/schema";

const { scenarios, personas } = loadKnowledge();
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
