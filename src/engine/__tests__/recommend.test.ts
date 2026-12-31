import { describe, expect, it } from "vitest";
import { recommend, type ScenarioLike } from "@/lib/recommend";

const scenario = (
  id: string,
  targetSkills: string[],
  difficulty = 3,
): ScenarioLike => ({ id, title: id, targetSkills, difficulty, hasBusinessGoal: true });

const SCENARIOS = [
  scenario("leicht_m2", ["M1", "M2"], 1),
  scenario("mittel_m2", ["M2", "M3"], 3),
  scenario("schwer_b2", ["B2", "M2"], 5),
  scenario("b3", ["B3"], 4),
];

const days = (n: number) => new Date(Date.now() - n * 86400000);

describe("recommend", () => {
  it("gibt null ohne Szenarien", () => {
    expect(
      recommend({ scenarios: [], progress: [], openMissionSkillIds: [], recentSessions: [] }),
    ).toBeNull();
  });

  it("wählt zuerst die Fähigkeit einer offenen Mission", () => {
    const r = recommend({
      scenarios: SCENARIOS,
      progress: [],
      openMissionSkillIds: ["B3"],
      recentSessions: [],
    });
    expect(r?.scenario.id).toBe("b3");
    expect(r?.reason).toContain("offene Mission");
  });

  it("nimmt bei mehreren Treffern das leichteste Szenario", () => {
    const r = recommend({
      scenarios: SCENARIOS,
      progress: [],
      openMissionSkillIds: ["M2"],
      recentSessions: [],
    });
    expect(r?.scenario.id).toBe("leicht_m2");
  });

  it("wiederholt das zuletzt gespielte Szenario nicht", () => {
    const r = recommend({
      scenarios: SCENARIOS,
      progress: [],
      openMissionSkillIds: ["M2"],
      recentSessions: [
        { scenarioId: "leicht_m2", targetSkillIds: ["M1", "M2"], startedAt: days(0) },
      ],
    });
    expect(r?.scenario.id).not.toBe("leicht_m2");
  });

  it("übt einen auffälligen Skill in einer anderen Situation", () => {
    const r = recommend({
      scenarios: SCENARIOS,
      progress: [
        { skillId: "M2", dataPoints: 3, estimate: 4, updatedAt: days(1) },
        { skillId: "B3", dataPoints: 3, estimate: 9, updatedAt: days(1) },
      ],
      openMissionSkillIds: [],
      recentSessions: [
        { scenarioId: "leicht_m2", targetSkillIds: ["M1", "M2"], startedAt: days(1) },
        { scenarioId: "b3", targetSkillIds: ["B3"], startedAt: days(2) },
      ],
    });
    expect(r?.scenario.id).toBe("mittel_m2");
    expect(r?.reason).toContain("anderen Situation");
  });

  it("behauptet keine Schwäche bei zu wenig Daten", () => {
    const r = recommend({
      scenarios: SCENARIOS,
      progress: [{ skillId: "M2", dataPoints: 1, estimate: 2, updatedAt: days(1) }],
      openMissionSkillIds: [],
      recentSessions: [],
    });
    expect(r?.reason).not.toContain("aufgefallen");
  });

  it("wählt sonst, was am längsten zurückliegt", () => {
    const r = recommend({
      scenarios: [scenario("a", ["M1"], 2), scenario("b", ["M2"], 2)],
      progress: [],
      openMissionSkillIds: [],
      recentSessions: [
        { scenarioId: "b", targetSkillIds: ["M2"], startedAt: days(1) },
        { scenarioId: "a", targetSkillIds: ["M1"], startedAt: days(30) },
      ],
    });
    expect(r?.scenario.id).toBe("a");
    expect(r?.reason).toContain("am längsten nicht geübt");
  });

  it("bevorzugt nie Geübtes vor lange Zurückliegendem", () => {
    const r = recommend({
      scenarios: [scenario("geübt", ["M1"], 2), scenario("neu", ["B3"], 2)],
      progress: [],
      openMissionSkillIds: [],
      recentSessions: [
        { scenarioId: "geübt", targetSkillIds: ["M1"], startedAt: days(60) },
      ],
    });
    expect(r?.scenario.id).toBe("neu");
    expect(r?.reason).toContain("noch nicht geübt");
  });

  it("behauptet nicht, etwas sei nie geübt, nur weil es viele Gespräche her ist", () => {
    const r = recommend({
      scenarios: [scenario("alt", ["M1"], 1), scenario("a", ["M2"], 2), scenario("b", ["B3"], 3)],
      progress: [],
      openMissionSkillIds: [],
      recentSessions: [
        ...Array.from({ length: 12 }, (_, i) =>
          i % 2
            ? { scenarioId: "a", targetSkillIds: ["M2"], startedAt: days(i + 1) }
            : { scenarioId: "b", targetSkillIds: ["B3"], startedAt: days(i + 1) },
        ),
        { scenarioId: "alt", targetSkillIds: ["M1"], startedAt: days(60) },
      ],
    });
    expect(r?.scenario.id).toBe("alt");
    expect(r?.reason).toContain("am längsten nicht geübt");
  });

  it("geht bei offener Mission alle passenden Szenarien durch, statt zu pendeln", () => {
    const passend = SCENARIOS.filter((s) => s.targetSkills.includes("M2"));
    const recentSessions: Array<{ scenarioId: string; targetSkillIds: string[]; startedAt: Date }> = [];
    for (let i = 0; i < passend.length; i++) {
      const r = recommend({ scenarios: SCENARIOS, progress: [], openMissionSkillIds: ["M2"], recentSessions });
      recentSessions.unshift({
        scenarioId: r!.scenario.id,
        targetSkillIds: r!.scenario.targetSkills,
        startedAt: new Date(2026, 1, i + 1),
      });
    }
    expect(new Set(recentSessions.map((s) => s.scenarioId)).size).toBe(passend.length);
  });
});
