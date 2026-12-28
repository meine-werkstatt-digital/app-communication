import { describe, expect, it } from "vitest";
import { confidenceFor, describeBasis, describeProgress, updateProgress, progressFromEvaluations } from "@/lib/progress";

describe("updateProgress", () => {
  it("übernimmt den ersten Wert unverändert", () => {
    const p = updateProgress(null, 7);
    expect(p.dataPoints).toBe(1);
    expect(p.estimate).toBe(7);
    expect(p.confidence).toBe("insufficient");
  });

  it("bildet den laufenden Mittelwert", () => {
    let p = updateProgress(null, 4);
    p = updateProgress(p, 8);
    expect(p.dataPoints).toBe(2);
    expect(p.estimate).toBeCloseTo(6);
  });

  it("begrenzt Ausreißer auf die Skala", () => {
    expect(updateProgress(null, 42).estimate).toBe(10);
    expect(updateProgress(null, -3).estimate).toBe(0);
  });

  it("steigert die Belastbarkeit erst mit genug Daten", () => {
    expect(confidenceFor(2)).toBe("insufficient");
    expect(confidenceFor(3)).toBe("low");
    expect(confidenceFor(8)).toBe("medium");
  });
});

describe("describeProgress", () => {
  it("sagt bei dünner Datenlage, dass keine Aussage möglich ist", () => {
    const text = describeProgress("Anschlussfragen", updateProgress(null, 3));
    expect(text).toContain("noch keine belastbare Aussage");
    expect(text).not.toContain("von 10");
  });

  it("weist bei drei bis sieben Gesprächen auf die schwache Basis hin", () => {
    let p = updateProgress(null, 6);
    p = updateProgress(p, 6);
    p = updateProgress(p, 6);
    expect(describeProgress("Discovery", p)).toContain("wenig belastbar");
  });

  it("nennt ab acht Gesprächen den Wert ohne Einschränkung", () => {
    let p = updateProgress(null, 6);
    for (let i = 0; i < 7; i++) p = updateProgress(p, 6);
    const text = describeProgress("Discovery", p);
    expect(text).toContain("6,0 von 10");
    expect(text).not.toContain("wenig belastbar");
  });
});

describe("describeBasis", () => {
  it("nennt die Datenbasis, aber nie den Wert (E14)", () => {
    let p = updateProgress(null, 6);
    p = updateProgress(updateProgress(p, 6), 6);
    const text = describeBasis("Discovery", p);
    expect(text).toBe("Discovery: Basis 3 Gespräche, wenig belastbar.");
    expect(text).not.toContain("von 10");
  });
});

describe("Fortschritt aus Bewertungen", () => {
  const finding = (sessionId: string, score: number | null, minute = 0) => ({
    sessionId,
    skillId: "M1",
    score,
    createdAt: new Date(2026, 0, 1, 0, minute),
  });

  it("zählt ein Gespräch nur einmal, auch mit zwei Befunden", () => {
    const [p] = progressFromEvaluations([finding("a", 4), finding("a", 6)]);
    expect(p?.dataPoints).toBe(1);
    expect(p?.estimate).toBe(5);
  });

  it("behält nichts von verworfenen Bewertungen", () => {
    expect(progressFromEvaluations([])).toEqual([]);
    const [p] = progressFromEvaluations([finding("a", 8, 1), finding("b", 4, 2), finding("c", null)]);
    expect(p?.dataPoints).toBe(2);
    expect(p?.estimate).toBe(6);
  });
});
