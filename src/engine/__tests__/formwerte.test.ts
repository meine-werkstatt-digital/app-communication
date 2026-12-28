import { describe, expect, it } from "vitest";
import { einerVon, ganzzahl, kalendertag, kennung, kennungen, pflichtzahl } from "@/lib/formwerte";

describe("ganzzahl", () => {
  it("nimmt ganze Zahlen innerhalb der Skala", () => {
    expect(ganzzahl("1", 1, 10, "Feld")).toBe(1);
    expect(ganzzahl(" 10 ", 1, 10, "Feld")).toBe(10);
    expect(ganzzahl("0", 0, 100, "Feld")).toBe(0);
  });

  it("lässt ein leeres Feld leer", () => {
    expect(ganzzahl("", 1, 10, "Feld")).toBeNull();
    expect(ganzzahl("  ", 1, 10, "Feld")).toBeNull();
    expect(ganzzahl(null, 1, 10, "Feld")).toBeNull();
  });

  it("lehnt ab, was die Kalibrierung verfälschen würde", () => {
    for (const wert of ["11", "0", "-3", "5.5", "5,5", "1e1", "0x5", "abc", "Infinity", "9999999999"]) {
      expect(() => ganzzahl(wert, 1, 10, "Unangenehm"), wert).toThrow(
        "Unangenehm: bitte eine ganze Zahl von 1 bis 10.",
      );
    }
  });

  it("lehnt eine Datei im Zahlenfeld ab", () => {
    expect(() => ganzzahl(new Blob(["5"]), 1, 10, "Feld")).toThrow();
  });
});

describe("pflichtzahl", () => {
  it("verlangt einen Wert", () => {
    expect(pflichtzahl("7", 1, 10, "Interesse")).toBe(7);
    expect(() => pflichtzahl("", 1, 10, "Interesse")).toThrow("Interesse");
    expect(() => pflichtzahl(null, 1, 10, "Interesse")).toThrow("Interesse");
  });
});

describe("kennung und kennungen", () => {
  it("lassen nur ASCII durch", () => {
    expect(kennung("M1")).toBe("M1");
    expect(kennung("mis_tpl-3")).toBe("mis_tpl-3");
    expect(kennung("Müll")).toBeNull();
    expect(kennung("a b")).toBeNull();
    expect(kennung("")).toBeNull();
    expect(kennung(null)).toBeNull();
    expect(kennung("x".repeat(65))).toBeNull();
  });

  it("lesen eine Liste, ohne Doppelte", () => {
    expect(kennungen('["M1","M2","M1"]')).toEqual(["M1", "M2"]);
  });

  it("stürzen bei Unlesbarem nicht ab", () => {
    expect(kennungen("[")).toEqual([]);
    expect(kennungen("kein json")).toEqual([]);
    expect(kennungen('{"a":1}')).toEqual([]);
    expect(kennungen('"M1"')).toEqual([]);
    expect(kennungen(null)).toEqual([]);
    expect(kennungen("")).toEqual([]);
  });

  it("verwerfen, was keine Kennung ist, und begrenzen die Länge", () => {
    expect(kennungen('["M1", 5, null, "<script>", {"x":1}]')).toEqual(["M1"]);
    const viele = JSON.stringify(Array.from({ length: 50 }, (_, i) => `K${i}`));
    expect(kennungen(viele)).toHaveLength(20);
  });
});

describe("einerVon", () => {
  const erlaubt = ["done", "skipped"] as const;

  it("nimmt erlaubte Werte und den Standard bei fehlender Angabe", () => {
    expect(einerVon("skipped", erlaubt, "done", "Ergebnis")).toBe("skipped");
    expect(einerVon(null, erlaubt, "done", "Ergebnis")).toBe("done");
    expect(einerVon("", erlaubt, "done", "Ergebnis")).toBe("done");
  });

  it("lehnt alles andere ab", () => {
    expect(() => einerVon("open", erlaubt, "done", "Ergebnis")).toThrow("Ergebnis: unbekannter Wert.");
    expect(() => einerVon("DONE", erlaubt, "done", "Ergebnis")).toThrow();
  });
});

describe("kalendertag", () => {
  it("liest einen Tag als Mitternacht UTC", () => {
    expect(kalendertag("2027-03-01")?.toISOString()).toBe("2027-03-01T00:00:00.000Z");
    expect(kalendertag("2028-02-29")?.toISOString()).toBe("2028-02-29T00:00:00.000Z");
  });

  it("lehnt ab, was kein Kalendertag ist", () => {
    for (const wert of [
      "2027-02-31",
      "2027-13-01",
      "2027-3-1",
      "01.03.2027",
      "2027-03-01T23:00:00-05:00",
      "275760-09-13",
      "2100-01-01",
      "morgen",
      "",
      null,
    ]) {
      expect(kalendertag(wert), String(wert)).toBeNull();
    }
  });
});
