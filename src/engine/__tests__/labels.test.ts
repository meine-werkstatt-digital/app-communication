import { describe, expect, it } from "vitest";
import { confidenceLabel, endedByLabel, minutesLabel, missionssatz, antwortzeit } from "@/lib/labels";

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

  it("setzt die Mission zu einem richtigen Satz zusammen", () => {
    const satz = (trigger: string, location: string, action: string) => {
      const s = missionssatz({ trigger, location, action });
      return `Wenn ${s.wenn} ${s.bei.wort} ${s.bei.ort}, dann ${s.dann}`;
    };
    const ganz = "Wenn ich morgen die Halle betrete bei Messe, dann frage ich jemanden";
    expect(satz("morgen die Halle betrete", "Messe", "frage ich jemanden")).toBe(ganz);
    expect(satz("Wenn ich morgen die Halle betrete", "bei Messe", "dann frage ich jemanden")).toBe(ganz);
    expect(satz("ich ankomme", "Auf dem Innungsabend", "grüße ich")).toBe(
      "Wenn ich ankomme auf dem Innungsabend, dann grüße ich",
    );
    expect(satz("wenn jemand allein steht", "Messe", "gehe ich hin")).toContain("Wenn jemand allein");
    expect(satz("ankomme", "Innungsabend", "grüße ich")).toContain("bei Innungsabend");
  });

  it("nennt lange Antwortzeiten in Minuten", () => {
    expect(antwortzeit(119)).toBe("119s");
    expect(antwortzeit(1800)).toBe("30 Min");
  });
});
