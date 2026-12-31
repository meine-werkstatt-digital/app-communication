import { describe, expect, it } from "vitest";
import {
  practised,
  strongestGrowth,
  suggestionFor,
  todaysLever,
  type RadarScenario,
  type RadarSession,
} from "@/lib/radar";
import type { ScoredFinding } from "@/lib/progress";

const day = (n: number) => new Date(Date.UTC(2026, 0, n));

function findings(skillId: string, scores: number[]): ScoredFinding[] {
  return scores.map((score, i) => ({ sessionId: `s${i}`, skillId, score, createdAt: day(i + 1) }));
}

const scenarios: RadarScenario[] = [
  { id: "leicht", title: "Leicht", world: "networking_business", targetSkills: ["a"], difficulty: 1, hasBusinessGoal: true },
  { id: "schwer", title: "Schwer", world: "networking_business", targetSkills: ["b"], difficulty: 3, hasBusinessGoal: true },
  { id: "bar", title: "Bar", world: "dating_social", targetSkills: ["c"], difficulty: 1, hasBusinessGoal: false },
];

function session(id: string, scenarioId = "leicht", extra: Partial<RadarSession> = {}): RadarSession {
  return {
    id,
    scenarioId,
    targetSkillIds: ["a"],
    startedAt: day(1),
    endedAt: null,
    replayFromTurn: null,
    replayOldText: null,
    ...extra,
  };
}

const base = {
  scenarios,
  progress: [],
  openMissionSkillIds: [],
  sessions: [] as RadarSession[],
  turns: [],
};

const turn = (sessionId: string, turnIndex: number, speaker = "user") => ({
  sessionId,
  turnIndex,
  speaker,
  content: "x",
  optionId: speaker === "user" ? "a1" : null,
});

describe("strongestGrowth", () => {
  it("meldet ohne Bewertungen fehlende Daten", () => {
    expect(strongestGrowth([])).toEqual({ state: "insufficient", conversations: 0 });
  });

  it("behauptet unter drei Gesprächen kein Wachstum", () => {
    expect(strongestGrowth(findings("a", [2, 9]))).toEqual({
      state: "insufficient",
      conversations: 2,
    });
  });

  it("wählt die Fähigkeit mit dem größten Zuwachs", () => {
    const result = strongestGrowth([...findings("a", [4, 4, 6]), ...findings("b", [3, 3, 8])]);
    expect(result).toEqual({ state: "grown", skillId: "b", sessionId: "s2", conversations: 3 });
  });

  it("zählt kleine Schwankungen und Rückschritte nicht als Wachstum", () => {
    expect(strongestGrowth(findings("a", [5, 5, 5.5])).state).toBe("flat");
    expect(strongestGrowth(findings("a", [5, 5, 6])).state).toBe("grown");
    expect(strongestGrowth(findings("b", [8, 8, 3])).state).toBe("flat");
  });

  it("zählt ein Gespräch mit mehreren Befunden als einen Datenpunkt", () => {
    const doppelt = [...findings("a", [2, 9]), ...findings("a", [2, 9])];
    expect(strongestGrowth(doppelt).state).toBe("insufficient");
  });

  it("überspringt Befunde ohne Wert", () => {
    const ohne = findings("a", [1, 2, 3]).map((f) => ({ ...f, score: null }));
    expect(strongestGrowth(ohne)).toEqual({ state: "insufficient", conversations: 0 });
  });
});

describe("todaysLever", () => {
  it("startet auf leerer Datenbank mit dem leichtesten Business-Szenario", () => {
    const lever = todaysLever(base);
    expect(lever).toMatchObject({ kind: "start", skillId: "a", scenario: { id: "leicht" } });
  });

  it("bleibt in der Welt des letzten Gesprächs", () => {
    const lever = todaysLever({ ...base, sessions: [session("s1", "bar")] });
    expect(lever).toMatchObject({ kind: "start", scenario: { id: "bar" } });
  });

  it("nimmt die schwächste belegte Fähigkeit", () => {
    const lever = todaysLever({
      ...base,
      progress: [{ skillId: "b", dataPoints: 3, estimate: 3, updatedAt: day(1) }],
    });
    expect(lever).toMatchObject({ kind: "start", skillId: "b", scenario: { id: "schwer" } });
  });

  it("stellt ein angefangenes Replay voran", () => {
    const open = session("s1", "leicht", { replayFromTurn: 2, replayOldText: "alt" });
    expect(todaysLever({ ...base, sessions: [open] })).toEqual({
      kind: "replay",
      sessionId: "s1",
      scenarioId: "leicht",
      next: "say",
    });
  });

  it("sagt nach der neuen Antwort, dass noch das Ende fehlt", () => {
    const open = session("s1", "leicht", { replayFromTurn: 2, replayOldText: "alt" });
    const lever = todaysLever({ ...base, sessions: [open], turns: [turn("s1", 0), turn("s1", 2)] });
    expect(lever).toMatchObject({ kind: "replay", next: "finish" });
  });

  it("schickt niemanden in ein freies Gespräch mit der KI zurück", () => {
    const open = session("s1", "leicht", { replayFromTurn: 2, replayOldText: "alt" });
    const frei = { ...turn("s1", 0), optionId: null };
    expect(todaysLever({ ...base, sessions: [open], turns: [frei] })?.kind).toBe("start");
  });

  it("ignoriert beendete, gelöschte und alte Replays", () => {
    const open = session("alt", "leicht", { replayFromTurn: 2, replayOldText: "alt" });
    const done = todaysLever({
      ...base,
      sessions: [{ ...open, endedAt: day(2) }],
    });
    expect(done?.kind).toBe("start");
    const pruned = todaysLever({ ...base, sessions: [{ ...open, replayOldText: null }] });
    expect(pruned?.kind).toBe("start");
    const buried = todaysLever({
      ...base,
      sessions: [session("1"), session("2"), session("3"), open],
    });
    expect(buried?.kind).toBe("start");
  });
});

describe("suggestionFor", () => {
  it("schlägt nur Szenarien der gewählten Welt vor", () => {
    const result = suggestionFor({ ...base, world: "dating_social" });
    expect(result?.scenario.id).toBe("bar");
  });
});

describe("practised", () => {
  it("zählt nur geöffnete Gespräche nicht, beendete ohne Wortlaut schon", () => {
    const sessions = [
      { id: "geoeffnet", endedAt: null, replayFromTurn: null },
      { id: "gesprochen", endedAt: null, replayFromTurn: null },
      { id: "wortlaut-geloescht", endedAt: day(1), replayFromTurn: null },
      { id: "replay-ab-anfang", endedAt: null, replayFromTurn: 0 },
    ];
    expect(practised(sessions, new Set(["gesprochen"])).map((s) => s.id)).toEqual([
      "gesprochen",
      "wortlaut-geloescht",
      "replay-ab-anfang",
    ]);
  });
});
