import { describe, expect, it } from "vitest";
import { datum, datumUhrzeit, tag, tagesnummer } from "@/lib/zeit";

describe("deutsche Zeit, egal wo der Server steht", () => {
  it("wechselt den Tag um Mitternacht in Berlin, nicht in UTC", () => {
    expect(tag(new Date("2026-07-01T21:59:00Z"))).toBe("2026-07-01");
    expect(tag(new Date("2026-07-01T22:00:00Z"))).toBe("2026-07-02"); // Sommerzeit
    expect(tag(new Date("2026-12-31T23:00:00Z"))).toBe("2027-01-01"); // Winterzeit
  });

  it("zählt über die Zeitumstellung hinweg ganze Tage", () => {
    const vorher = new Date("2026-10-24T12:00:00Z");
    const nachher = new Date("2026-10-26T12:00:00Z");
    expect(tagesnummer(nachher) - tagesnummer(vorher)).toBe(2);
  });

  it("zeigt die Uhrzeit wie auf der Uhr des Nutzers", () => {
    expect(datumUhrzeit(new Date("2026-12-24T18:30:00Z"))).toBe("24.12.2026, 19:30");
  });

  it("schreibt ein Datum mit und ohne eigene Angaben in deutscher Zeit", () => {
    const silvester = new Date("2026-12-31T23:30:00Z");
    expect(datum(silvester)).toBe("1.1.2027");
    expect(datum(silvester, { day: "numeric", month: "long" })).toBe("1. Januar");
  });
});
