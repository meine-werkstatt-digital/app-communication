import { describe, expect, it } from "vitest";
import { describe as describeSummary, describeComparison, describeRejection, isApproach, summarise, type CalibrationRow } from "@/lib/calibration";

const row = (p: number | null, a: number | null, fear: boolean | null, resolved = true): CalibrationRow => ({
  predictedRejectionPct: 50,
  predictedDiscomfort: p,
  actualDiscomfort: a,
  predictedFear: fear === null ? null : "Sie geht weg",
  fearMaterialized: fear,
  resolvedAt: resolved ? new Date() : null,
});

describe("summarise", () => {
  it("meldet unzureichende Datenlage statt einen Trend zu erfinden", () => {
    const s = summarise([row(8, 3, false), row(7, 4, false)]);
    expect(s.confidence).toBe("insufficient");
    expect(describeSummary(s)).toContain("reicht noch nicht");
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
        predictedFear: "Sie geht weg",
        fearMaterialized: null,
        resolvedAt: new Date(),
      },
    ]);
    expect(summary.resolved).toBe(0);
    expect(summary.fearRate).toBeNull();
  });
});

describe("Missionen ohne Vorhersage", () => {
  const ohne: CalibrationRow = {
    predictedRejectionPct: null,
    predictedDiscomfort: null,
    actualDiscomfort: 4,
    predictedFear: null,
    fearMaterialized: false,
    resolvedAt: new Date(),
  };

  it("zählen nicht als ausgebliebene Befürchtung", () => {
    const s = summarise([ohne, ohne, ohne, row(5, 5, true)]);
    expect(s.resolved).toBe(1);
    expect(s.fearRate).toBe(1);
  });

  it("zeigen keinen Vergleich, wo es keinen gibt", () => {
    expect(describeComparison(ohne)).toBe("");
    expect(describeComparison(row(8, 3, false))).toBe(
      "Erwartet: 8 / Erlebt: 3 · Befürchtung nicht eingetreten",
    );
  });
});

describe("Datenbasis je Aussage", () => {
  it("verallgemeinert eine einzelne Befürchtung nicht über acht Missionen", () => {
    const text = describeSummary(
      summarise([row(7, 4, true), ...Array.from({ length: 7 }, () => row(7, 4, null))]),
    );
    expect(text).toContain("unangenehmer, als es dann ist. Basis: 8 Missionen.");
    expect(text).not.toContain("Befürchtung");
  });

  it("nennt bei jeder Aussage ihre eigene Basis", () => {
    const text = describeSummary(
      summarise([
        ...Array.from({ length: 3 }, () => row(7, 4, false)),
        ...Array.from({ length: 5 }, () => row(7, 4, null)),
      ]),
    );
    expect(text).toContain("0 Prozent der Fälle eingetreten. Basis: 3 Missionen, wenig belastbar.");
  });

  it("sagt, was fehlt, wenn keine Angabe oft genug vorliegt", () => {
    const s = summarise([row(7, 4, null), row(7, 4, null), row(null, null, true)]);
    expect(s.confidence).toBe("insufficient");
    expect(describeSummary(s)).toContain("keine Angabe liegt oft genug vor");
  });
});

describe("erwartete Ablehnung", () => {
  const n = (count: number, approach?: boolean) =>
    Array.from({ length: count }, () => ({ ...row(5, 5, null, false), approach }));

  it("sagt unter drei Missionen nichts", () => {
    expect(describeRejection(summarise(n(2)))).toBeNull();
    expect(describeRejection(summarise(n(3)))).toContain("50 Prozent");
    expect(describeRejection(summarise(n(3)))).toContain("Basis für deinen Wert: 3 Missionen, wenig belastbar.");
  });

  it("vergleicht nur Missionen, in denen jemand angesprochen wird", () => {
    expect(isApproach(["Z1", "M1"])).toBe(true);
    expect(isApproach(["B4", "M7"])).toBe(false);
    expect(describeRejection(summarise([...n(2, true), ...n(5, false)]))).toBeNull();
  });
});
