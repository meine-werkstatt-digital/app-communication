import { describe, expect, it } from "vitest";
import { findeNamen } from "@/lib/rolle";

const nenntNamen = (text: string, freitext = false) => findeNamen(text, freitext) !== null;

describe("findeNamen", () => {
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

  it("erkennt verbreitete Vornamen ohne Anrede", () => {
    expect(findeNamen("Mit Sabine über den Auftrag geredet", true)).toBe("Sabine");
    expect(findeNamen("Hans-Peter war dabei", true)).toBe("Hans-Peter");
    expect(findeNamen("Inhaber, Thomas", false)).toBe("Thomas");
    expect(findeNamen("Kaffee an Petras Stand", true)).toBe("Petras");
  });

  it("lässt Wörter durch, die nur wie Vornamen aussehen", () => {
    for (const text of [
      "Max 10 Leute am Stand",
      "Im Ernst, das war gut",
      "Ich habe die Mark gesetzt, am Kai, bis Jan",
      "Annahme, Evaluation, Karlsruhe, Petrischale",
      "Peterstraße, Martinshorn",
      "Paulaner und Frankfurt",
    ]) {
      expect(findeNamen(text, true), text).toBe(null);
    }
  });
});
