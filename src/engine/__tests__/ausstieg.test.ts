/**
 * Wann die Figur geht (E53).
 *
 * Gemessen wird mit den echten Figuren der Wissensbasis: viele starten auf, unter
 * oder knapp über ihrer Schwelle. Ein einziger schwacher Satz beendete das
 * Gespräch, bevor es ein Feedback geben konnte (E88).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { parse } from "yaml";
import type { PersonaState } from "@/db/schema";
import { exitLimits, simulationSystem } from "../prompts";
import { runTurn, type SimulationContext } from "../simulation";

let antwort = "";
vi.mock("../providers", () => ({
  provider: () => ({ streamTurn: async () => antwort }),
}));

type Figur = { id: string; exit_threshold?: number; initial_state: PersonaState };
const figuren = parse(readFileSync("knowledge/personas.yaml", "utf8")) as Figur[];

function kontext(f: Figur): SimulationContext {
  return {
    personaName: f.id,
    personaRole: null,
    personaDescription: "",
    stateDynamics: [],
    typicalLines: [],
    scenarioTitle: "",
    scenarioSituation: "",
    world: "networking_business",
    isWinnable: true,
    exitThreshold: f.exit_threshold ?? 2,
    initialState: f.initial_state,
    state: f.initial_state,
  };
}

async function zug(f: Figur, zustand: Partial<PersonaState> & { ends_conversation?: boolean }) {
  antwort = `Aha.\n<zustand>${JSON.stringify({ ...f.initial_state, ...zustand })}</zustand>`;
  return runTurn(kontext(f), [{ speaker: "user", content: "Moin." }], () => {});
}

describe("Ausstieg der Figur", () => {
  it.each(figuren.map((f) => [f.id, f] as const))(
    "%s bleibt nach einem Beitrag ohne Veränderung im Gespräch",
    async (_id, f) => {
      expect((await zug(f, {})).endsConversation).toBe(false);
    },
  );

  it.each(figuren.map((f) => [f.id, f] as const))(
    "%s geht, wenn Interesse oder Geduld auf null fällt",
    async (_id, f) => {
      expect((await zug(f, { interest: 0 })).endsConversation).toBe(true);
      expect((await zug(f, { patience: 0 })).endsConversation).toBe(true);
    },
  );

  it.each(
    figuren.filter((f) => f.initial_state.interest > 1).map((f) => [f.id, f] as const),
  )("%s bleibt nach einem Punkt Verlust und geht an der Grenze", async (_id, f) => {
    const { interest, patience } = f.initial_state;
    expect((await zug(f, { interest: interest - 1, patience: patience - 1 })).endsConversation).toBe(false);
    const grenze = exitLimits(f.exit_threshold ?? 2, f.initial_state);
    expect((await zug(f, { interest: grenze.interest })).endsConversation).toBe(true);
    expect((await zug(f, { patience: grenze.patience })).endsConversation).toBe(true);
  });

  it("lässt die Schwelle gelten, wenn die Figur darüber startet", () => {
    expect(exitLimits(2, { interest: 5, patience: 6 })).toEqual({ interest: 2, patience: 2 });
    expect(exitLimits(3, { interest: 5, patience: 3 })).toEqual({ interest: 3, patience: 1 });
  });

  it("geht auch, wenn sich die Figur ausdrücklich verabschiedet", async () => {
    expect((await zug(figuren[0], { ends_conversation: true })).endsConversation).toBe(true);
  });

  it("nennt dem Modell dieselben Grenzen, die der Code anwendet", () => {
    const f = { ...kontext(figuren[0]), exitThreshold: 3 };
    f.initialState = { ...f.initialState, interest: 1, patience: 8 };
    const text = simulationSystem(f);
    expect(text).toContain("interest auf 0 oder darunter");
    expect(text).toContain("patience auf 3 oder darunter");
  });
});
