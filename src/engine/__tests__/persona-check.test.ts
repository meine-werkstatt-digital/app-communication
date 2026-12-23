import { describe, expect, it } from "vitest";
import { summarisePersonaAnswers } from "@/lib/persona-check";

describe("Persona-Prüfung als Text", () => {
  it("nennt jede Figur, auch die unbeantwortete", () => {
    const text = summarisePersonaAnswers(
      [
        { id: "a", name: "Tischler" },
        { id: "b", name: "Dachdecker" },
      ],
      { a: { verdict: "anders", note: " Eher 12 Leute " } },
    );
    expect(text).toBe("Tischler (a): anders. Eher 12 Leute\nDachdecker (b): offen");
  });
});
