import { describe, expect, it } from "vitest";
import { absender, Bremse } from "../../lib/bremse";

const MINUTE = 60_000;

describe("Bremse gegen das Raten von Zugangscodes", () => {
  it("sperrt nach der erlaubten Zahl und gibt nach dem Zeitfenster wieder frei", () => {
    const b = new Bremse(3, 15 * MINUTE);
    for (const wert of ["a", "b"]) b.merke("x", wert, 0);
    expect(b.gesperrt("x", 0)).toBe(false);
    b.merke("x", "c", MINUTE);
    expect(b.gesperrt("x", MINUTE)).toBe(true);
    expect(b.gesperrt("y", MINUTE)).toBe(false);
    expect(b.gesperrt("x", 15 * MINUTE)).toBe(false);
    b.merke("x", "d", 15 * MINUTE);
    expect(b.gesperrt("x", 15 * MINUTE)).toBe(false);
  });

  it("zählt denselben Wert einmal: ein Handy mit altem Cookie sperrt sich nicht aus", () => {
    const b = new Bremse(3);
    for (let i = 0; i < 50; i++) b.merke("x", "altes-cookie");
    expect(b.gesperrt("x")).toBe(false);
  });

  it("vergisst nach einer erfolgreichen Anmeldung", () => {
    const b = new Bremse(1);
    b.merke("x", "a");
    b.vergiss("x");
    expect(b.gesperrt("x")).toBe(false);
  });

  it("merkt sich nicht unbegrenzt viele Absender, der älteste geht zuerst", () => {
    const b = new Bremse(1, MINUTE, 2);
    for (const wer of ["alt", "mittel", "neu"]) b.merke(wer, "a", 0);
    expect([b.gesperrt("alt", 0), b.gesperrt("mittel", 0), b.gesperrt("neu", 0)]).toEqual([false, true, true]);
  });
});

describe("Woran ein Absender erkannt wird", () => {
  const von = (ip?: string) =>
    absender(new Request("https://app.example", { headers: ip ? { "cf-connecting-ip": ip } : {} }));

  it("fasst einen IPv6-Anschluss zusammen, auch in Kurzschreibweise", () => {
    expect(von("203.0.113.7")).toBe("203.0.113.7");
    expect(von("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe(von("2001:db8:1:2::1"));
    expect(von("2001:db8::1")).toBe(von("2001:db8::ffff:2"));
    expect(von("2001:db8:1:2::1")).not.toBe(von("2001:db8:1:3::1"));
    expect(von("::1")).toBe("0:0:0:0");
    expect(von()).toBe("unbekannt");
  });
});
