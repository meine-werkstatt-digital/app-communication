import { describe, expect, it } from "vitest";
import {
  cutoffDate,
  DEFAULT_RETENTION_DAYS,
  describeRetention,
  expiredTurns,
  retentionDays,
} from "@/lib/retention";

const now = new Date("2026-09-07T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86400000);

describe("expiredTurns", () => {
  it("wählt nur Gespräche älter als die Frist", () => {
    const turns = [
      { sessionId: "alt", createdAt: daysAgo(120) },
      { sessionId: "grenzfall", createdAt: daysAgo(89) },
      { sessionId: "neu", createdAt: daysAgo(1) },
    ];
    expect(expiredTurns(turns, 90, now).map((t) => t.sessionId)).toEqual(["alt"]);
  });

  it("nimmt ein spät fortgesetztes Gespräch ganz, nie halb", () => {
    const turns = [
      { sessionId: "a", createdAt: daysAgo(95) },
      { sessionId: "a", createdAt: daysAgo(1) },
      { sessionId: "b", createdAt: daysAgo(1) },
    ];
    expect(expiredTurns(turns, 90, now)).toHaveLength(2);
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
    expect(describeRetention(0, 42, 90)).toContain("keiner älter");
  });

  it("nennt Zahl und was erhalten bleibt", () => {
    const text = describeRetention(12, 42, 90);
    expect(text).toContain("12 von 42");
    expect(text).toContain("Auswertungen und Vorhersagen bleiben erhalten");
  });

  it("bleibt bei einem einzigen Beitrag in der Einzahl", () => {
    expect(describeRetention(0, 1, 90)).toBe("1 gespeicherter Beitrag, nicht älter als 90 Tage.");
    expect(describeRetention(1, 1, 90)).toMatch(/^1 von 1 Beitrag gehört zu einem Gespräch, das /);
    expect(describeRetention(1, 5, 90)).toMatch(/^1 von 5 Beiträgen gehört zu einem Gespräch, das /);
  });
});

describe("retentionDays", () => {
  it("nimmt den Standard ohne Angabe", () => {
    expect(retentionDays({})).toBe(DEFAULT_RETENTION_DAYS);
  });

  it("nimmt einen gesetzten Wert", () => {
    expect(retentionDays({ RETENTION_DAYS: "30" })).toBe(30);
    expect(retentionDays({ RETENTION_DAYS: "1" })).toBe(1);
  });

  it("faellt bei Unsinn auf den Standard zurueck, statt alles zu loeschen", () => {
    // Eine Null oder ein Tippfehler in der Umgebungsvariable darf nicht die
    // gesamte Historie kosten.
    for (const wert of ["0", "-5", "", "abc", "null"]) {
      expect(retentionDays({ RETENTION_DAYS: wert })).toBe(DEFAULT_RETENTION_DAYS);
    }
  });

  it("schneidet Nachkommastellen ab", () => {
    expect(retentionDays({ RETENTION_DAYS: "7.9" })).toBe(7);
  });
});
