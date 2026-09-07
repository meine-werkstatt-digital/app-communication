import { describe, expect, it } from "vitest";
import { cutoffDate, describeRetention, expiredTurns } from "@/lib/retention";

const now = new Date("2026-09-07T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86400000);

describe("expiredTurns", () => {
  it("wählt nur Beiträge älter als die Frist", () => {
    const turns = [
      { id: "alt", createdAt: daysAgo(120) },
      { id: "grenzfall", createdAt: daysAgo(89) },
      { id: "neu", createdAt: daysAgo(1) },
    ];
    expect(expiredTurns(turns, 90, now).map((t) => t.id)).toEqual(["alt"]);
  });

  it("gibt bei leerer Liste nichts zurück", () => {
    expect(expiredTurns([], 90, now)).toEqual([]);
  });

  it("berechnet das Grenzdatum korrekt", () => {
    expect(cutoffDate(90, now).toISOString().slice(0, 10)).toBe("2026-06-09");
  });
});

describe("describeRetention", () => {
  it("sagt, wenn nichts gespeichert ist", () => {
    expect(describeRetention(0, 0, 90)).toContain("Noch keine");
  });

  it("sagt, wenn nichts ansteht", () => {
    expect(describeRetention(0, 42, 90)).toContain("keiner aelter");
  });

  it("nennt Zahl und was erhalten bleibt", () => {
    const text = describeRetention(12, 42, 90);
    expect(text).toContain("12 von 42");
    expect(text).toContain("Bewertungen und Kalibrierung bleiben erhalten");
  });
});
