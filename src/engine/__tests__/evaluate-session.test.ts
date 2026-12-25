import { beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateSession, type Finding } from "../evaluation";
import type { Turn } from "../metrics";
import { evaluationTimeoutMs } from "../providers/types";
import { STALE_AFTER_MS } from "@/lib/evaluation-job";
import { maxDuration } from "../../../app/api/sessions/[id]/evaluate/route";

const evaluate = vi.fn();
vi.mock("../providers", () => ({
  provider: () => ({ evaluate }),
  hasApiKey: () => false,
  keyName: () => "",
}));

const turns: Turn[] = [
  { speaker: "user", content: "Was machen Sie beruflich?" },
  { speaker: "persona", content: "Dachdecker." },
  { speaker: "user", content: "Ich gebe 20 Prozent Rabatt." },
];

const finding = (over: Partial<Finding> = {}): Finding => ({
  skill_id: "M1",
  principle_id: "P1",
  observation: "Du hast gefragt.",
  quote: "Was machen Sie beruflich?",
  next_step: "Greif ein Wort aus der Antwort auf.",
  alternative: null,
  confidence: "low",
  score: 6,
  replay_from_turn: 0,
  ...over,
});

const ctx = {
  scenarioGoal: "z",
  scenarioSituation: "s",
  scenarioNote: null,
  personaNote: null,
  isWinnable: true,
  world: "networking_business",
  targetSkills: ["M1", "M2"].map((id) => ({
    id,
    name: id,
    description: null,
    commonMistakes: [],
    principleIds: [],
  })),
  criteria: [],
  personaEnded: false,
};

/** Jede Liste ist die Antwort auf einen Aufruf. */
const antworten = (...listen: Finding[][]) =>
  listen.forEach((findings) => evaluate.mockResolvedValueOnce({ findings }));

describe("evaluateSession", () => {
  beforeEach(() => evaluate.mockReset());

  it("fragt nicht noch einmal, wenn das Modell selbst keinen Beleg nennt", async () => {
    antworten([finding(), finding({ skill_id: "M2", quote: " " })]);
    const { findings, calls } = await evaluateSession(ctx, turns);
    expect(calls).toBe(1);
    expect(findings.map((f) => f.skill_id)).toEqual(["M1"]);
  });

  it("fragt bei einem Zahlenwert im Text einmal nach und verwirft ihn danach", async () => {
    const mitWert = finding({ observation: "Dein Redeanteil lag bei 63 Prozent." });
    antworten([mitWert], [mitWert, finding({ skill_id: "M2" })]);
    const { findings, calls } = await evaluateSession(ctx, turns);
    expect(calls).toBe(2);
    expect(findings.map((f) => f.skill_id)).toEqual(["M2"]);
  });

  it("lässt Zahlen stehen, die im Gespräch gefallen sind, und Angaben ohne Urteil", async () => {
    antworten([
      finding({ observation: "Du nennst sofort 20 Prozent Rabatt." }),
      finding({ skill_id: "M2", next_step: "Warte 2 Sekunden, bevor du antwortest." }),
    ]);
    expect((await evaluateSession(ctx, turns)).findings).toHaveLength(2);
  });

  it("zeigt keinen Wert außerhalb der Skala", async () => {
    antworten([finding({ score: 85 }), finding({ skill_id: "M2", score: 0.6 })]);
    expect((await evaluateSession(ctx, turns)).findings.map((f) => f.score)).toEqual([null, null]);
  });

  it("gibt pro Fähigkeit genau einen nächsten Schritt", async () => {
    antworten([finding(), finding({ next_step: "Noch etwas." })]);
    expect((await evaluateSession(ctx, turns)).findings).toHaveLength(1);
  });

  it("behält belegte Befunde, wenn die Nachfrage scheitert", async () => {
    antworten([finding(), finding({ skill_id: "M2", quote: "erfunden" })]);
    evaluate.mockRejectedValueOnce(new Error("429"));
    expect((await evaluateSession(ctx, turns)).findings.map((f) => f.skill_id)).toEqual(["M1"]);
  });

  it("meldet den Fehler, wenn nichts belegt war", async () => {
    antworten([finding({ quote: "erfunden" })]);
    evaluate.mockRejectedValueOnce(new Error("429"));
    await expect(evaluateSession(ctx, turns)).rejects.toThrow("429");
  });

  it("gibt beiden Aufrufen dieselbe Frist, damit die Nachfrage sie nicht verdoppelt", async () => {
    antworten([finding({ quote: "erfunden" })], [finding()]);
    await evaluateSession(ctx, turns);
    const [[erster], [zweiter]] = evaluate.mock.calls;
    expect(erster.signal).toBeInstanceOf(AbortSignal);
    expect(zweiter.signal).toBe(erster.signal);
  });

  it("bleibt auf Vercel unter der Laufzeit der Route", () => {
    expect(evaluationTimeoutMs({ VERCEL: "1" })).toBeLessThan(maxDuration * 1000);
    expect(evaluationTimeoutMs({})).toBeLessThan(STALE_AFTER_MS);
  });
});
