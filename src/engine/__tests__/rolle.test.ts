import { describe, expect, it } from "vitest";
import { nenntNamen } from "@/lib/rolle";

describe("nenntNamen", () => {
  it("erkennt einen Namen mit Anrede", () => {
    for (const text of ["Herr Muster", "GF Tischlerei, Frau Beispiel", "Dr. Muster, Verband", "mit Herrn Öztest"]) {
      expect(nenntNamen(text), text).toBe(true);
    }
  });

  it("lässt Rollen durch", () => {
    for (const text of [
      "GF Tischlerei, ca. 10 Mitarbeiter",
      "Frau, Mitte 40, an der Bar",
      "Frau Mitte 40",
      "Herr Dr. der Kammer",
      "Bauherr Neubau",
    ]) {
      expect(nenntNamen(text), text).toBe(false);
    }
  });

  it("erkennt Namen im Freitext, ohne normale Sätze abzulehnen", () => {
    for (const text of ["Kaffee mit Herrn Muster", "Gut gelaufen. Frau Beispiel hat gelacht"]) {
      expect(nenntNamen(text, true), text).toBe(true);
    }
    for (const text of ["dass die Frau Interesse zeigt", "Ich habe einer Frau Kaffee geholt"]) {
      expect(nenntNamen(text, true), text).toBe(false);
    }
  });
});
