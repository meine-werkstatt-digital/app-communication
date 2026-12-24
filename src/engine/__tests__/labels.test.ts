import { describe, expect, it } from "vitest";
import { confidenceLabel, endedByLabel, minutesLabel } from "@/lib/labels";

describe("Beschriftungen", () => {
  it("zeigt nie den englischen Rohwert", () => {
    expect(endedByLabel("user")).toBe("von dir beendet");
    expect(endedByLabel("limit")).toBe("Höchstlänge erreicht");
    expect(endedByLabel("timeout")).toBe("Wortlaut abgelaufen");
    expect(endedByLabel(null)).toBe("offen");
    expect(confidenceLabel("low")).toBe("niedrig");
  });

  it("unterscheidet Einzahl und Mehrzahl", () => {
    expect(minutesLabel(60)).toBe("1 Minute");
    expect(minutesLabel(120)).toBe("2 Minuten");
  });
});
