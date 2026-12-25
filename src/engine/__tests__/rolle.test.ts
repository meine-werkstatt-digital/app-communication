import { describe, expect, it } from "vitest";
import { findeNamen, namensHinweis } from "@/lib/rolle";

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

  it("erkennt verbreitete Nachnamen ohne Anrede", () => {
    expect(findeNamen("Müller hat zugesagt", true)).toBe("Müller");
    expect(findeNamen("GF Tischlerei Schmidt")).toBe("Schmidt");
    expect(findeNamen("am Stand von Webers", true)).toBe("Webers");
  });

  it("erkennt Namen in jeder Schreibweise", () => {
    for (const text of [
      "mit sabine geredet",
      "SABINE war da",
      "Joerg und ich",
      "Mu\u0308ller war da",
      "herr Beispielmann",
      "HERR MUSTER",
      "Dr Beispielmann",
      "Hr Beispielmann",
    ]) {
      expect(findeNamen(text, true), text).not.toBe(null);
    }
  });

  it("erkennt seltene Namen, wenn der Satz sie als Namen ausweist", () => {
    expect(findeNamen("ein Dachdecker namens Beispielmann", true)).toBe("Beispielmann");
    expect(findeNamen("Er heißt Beispielmann", true)).toBe("Beispielmann");
    expect(findeNamen("J. Beispielmann, Dachdecker")).toBe("Beispielmann");
  });

  it("erkennt Kontaktdaten und sagt das auch so", () => {
    for (const text of ["inhaber@beispiel.de", "Tel. 0171 0000000", "+49 171 0000000", "0341/000000"]) {
      const fund = findeNamen(text, true);
      expect(fund, text).not.toBe(null);
      expect(namensHinweis(fund as string)).toContain("Kontaktdaten");
    }
    expect(namensHinweis("Sabine")).toContain("einem Namen");
  });

  it("lässt Berufe, Titel und normale Sätze durch", () => {
    for (const text of [
      "Schneider, Zimmermann, Koch, Maurer und Schreiner am Tisch",
      "Der Keller war klein, der Bauer kam aus Braunschweig",
      "Frau Bürgermeisterin hat eröffnet, Herr Geschäftsführer auch",
      "frank und frei gesagt",
      "Das heißt Arbeit, und die Messe heißt Bautage",
      "Halle B. Danach Kaffee",
      "z. B. Kunden mit 10 bis 20 Leuten",
      "Als Frau Karriere machen",
      "Am 24.12.2026 um 08:30 Uhr, Halle 04, 200 000 Besucher",
    ]) {
      expect(findeNamen(text, true), text).toBe(null);
    }
    for (const text of ["Inhaber Tischlerei, etwa 10 Mitarbeiter", "GF SHK, ca. 25 Leute", "z. B. Bauleiter"]) {
      expect(findeNamen(text), text).toBe(null);
    }
  });

  it("erkennt Telefonnummern in jeder üblichen Schreibweise und Profile", () => {
    for (const text of [
      "(0171) 1234567",
      "+49 (0)171 1234567",
      "0171.1234567",
      "0171 / 123 45 67",
      "https://www.linkedin.com/in/muster-beispiel",
    ]) {
      expect(findeNamen(text, true), text).not.toBeNull();
    }
    for (const text of ["Am 01.02.2027 um 08:00", "Halle 003, Stand 120", "0 bis 100 Leute (oder 200)"]) {
      expect(findeNamen(text, true), text).toBeNull();
    }
  });
});
