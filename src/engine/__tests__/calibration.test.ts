import { describe, expect, it } from "vitest";
import { describe as describeSummary, summarise, type CalibrationRow } from "@/lib/calibration";

const row = (p: number | null, a: number | null, fear: boolean | null, resolved = true): CalibrationRow => ({
  predictedRejectionPct: 50,
  predictedDiscomfort: p,
  actualDiscomfort: a,
  fearMaterialized: fear,
  resolvedAt: resolved ? new Date() : null,
});

describe("summarise", () => {
  it("meldet unzureichende Datenlage statt einen Trend zu erfinden", () => {
    const s = summarise([row(8, 3, false), row(7, 4, false)]);
    expect(s.confidence).toBe("insufficient");
    expect(describeSummary(s)).toContain("reichen");
  });

  it("erkennt systematische Überschätzung", () => {
    const s = summarise([row(8, 3, false), row(9, 4, false), row(7, 3, false)]);
    expect(s.confidence).toBe("low");
    expect(s.discomfortGap).toBeCloseTo(4.67, 1);
    expect(describeSummary(s)).toContain("unangenehmer, als es dann ist");
  });

  it("zählt nur aufgelöste Missionen", () => {
    const s = summarise([row(8, 3, false), row(8, null, null, false)]);
    expect(s.resolved).toBe(1);
  });

  it("berechnet die Rate eingetretener Befürchtungen", () => {
    const s = summarise([row(5, 5, true), row(5, 5, false), row(5, 5, false), row(5, 5, false)]);
    expect(s.fearRate).toBeCloseTo(0.25);
  });
});

describe("übersprungene Missionen", () => {
  it("zählen weder als Fall noch als nicht eingetretene Befürchtung", () => {
    const summary = summarise([
      {
        predictedRejectionPct: 50,
        predictedDiscomfort: 8,
        actualDiscomfort: null,
        fearMaterialized: null,
        resolvedAt: new Date(),
      },
    ]);
    expect(summary.resolved).toBe(0);
    expect(summary.fearRate).toBeNull();
  });
});
