import { describe, expect, it } from "vitest";
import type { DialogStep } from "../dialog";
import { rueckfragePrompt, rueckfrageSystem } from "../prompts";

const step: DialogStep = {
  line: "„Ja?“",
  skill: "M1",
  principle: "P4",
  tip: "Tipp",
  options: [{ id: "a1", effect: "strong", text: "Guten Tag.", reply: "„Tag.“", why: "Weil.", end: "user" }],
};
const kontext = {
  world: "networking_business",
  scenarioTitle: "Titel",
  situation: "Lage",
  goal: "Ziel",
  personaName: "Der Tischler",
  personaDescription: "Skeptisch.",
  verlauf: [{ speaker: "persona" as const, content: "„Ja?“" }],
  step,
  gewaehlt: null,
  frage: "Was könnte ich hier sagen?",
};

describe("Rückfrage an die KI", () => {
  it("schickt Lage, Gespräch, Antworten und Frage mit", () => {
    const prompt = rueckfragePrompt(kontext);
    for (const teil of ["Titel", "Lage", "Ziel", "Der Tischler", "FIGUR: „Ja?“", "Guten Tag.", "Weil."]) {
      expect(prompt).toContain(teil);
    }
    expect(prompt).toContain("<frage>\nWas könnte ich hier sagen?\n</frage>");
  });

  it("verrät vor der Wahl nicht die beste Antwort", () => {
    expect(rueckfragePrompt(kontext)).toContain("noch nicht gewählt");
    expect(rueckfragePrompt({ ...kontext, gewaehlt: "Guten Tag." })).toContain('gewählt: "Guten Tag."');
  });

  it("rät beim Kennenlernen nie zum Nachhaken und urteilt nicht über Anbeißen", () => {
    expect(rueckfrageSystem("dating_social")).toMatch(/Nach einem Nein rätst du nie zum Nachhaken/);
    expect(rueckfrageSystem("dating_social")).toMatch(/nie, ob die andere Person anbeißt/);
    expect(rueckfrageSystem("networking_business")).not.toMatch(/anbeißt/);
  });

  it("verbietet erfundene Quellen", () => {
    expect(rueckfrageSystem("networking_business")).toMatch(/Erfinde keine Studien/);
  });
});
