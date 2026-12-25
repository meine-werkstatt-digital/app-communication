import { describe, expect, it } from "vitest";
import { analyseSpeech, describeSpeech, joinTranscripts } from "@/lib/speech";

describe("analyseSpeech", () => {
  it("zählt Wörter und Füllwörter", () => {
    const s = analyseSpeech("Ähm, also ich wollte halt fragen, wie das läuft.", 6000);
    expect(s.words).toBe(9);
    expect(s.fillers).toBe(3);
    expect(s.fillersUsed).toEqual(["also", "halt", "ähm"]);
  });

  it("berechnet das Sprechtempo", () => {
    const s = analyseSpeech("eins zwei drei vier fünf sechs", 6000);
    expect(s.wordsPerMinute).toBe(60);
  });

  it("nennt kein Tempo bei zu kurzer Dauer", () => {
    expect(analyseSpeech("eins zwei", 1000).wordsPerMinute).toBeNull();
  });

  it("nennt kein Tempo ohne Dauer", () => {
    expect(analyseSpeech("eins zwei drei", null).wordsPerMinute).toBeNull();
  });

  it("kommt mit einem leeren Beitrag zurecht", () => {
    const s = analyseSpeech("", 5000);
    expect(s.words).toBe(0);
    expect(s.fillerRate).toBeNull();
  });

  it("streicht Satzzeichen nicht als Wörter mit", () => {
    expect(analyseSpeech("Hallo, wie geht es dir?", 5000).words).toBe(5);
  });

  it("wertet inhaltlich gemeinte Wörter nicht als Füllwörter", () => {
    // "eigentlich" steht bewusst nicht auf der Liste: es kann inhaltlich
    // gemeint sein, und falsches Anstreichen ist schlimmer als kein Feedback.
    expect(analyseSpeech("Was ist eigentlich dein Plan gewesen?", 5000).fillers).toBe(0);
    expect(analyseSpeech("Das ist quasi ein Neubau.", 5000).fillers).toBe(0);
  });
});

describe("describeSpeech", () => {
  it("schweigt bei zu wenigen Wörtern", () => {
    expect(describeSpeech(analyseSpeech("Ja gut.", 3000))).toBeNull();
  });

  it("nennt Tempo und Füllwörter mit Beleg", () => {
    const text = describeSpeech(
      analyseSpeech("Ähm also ich weiß nicht so genau was ich sagen soll ähm", 10000),
    );
    expect(text).toContain("Wörter pro Minute, Denkpausen mitgerechnet");
    expect(text).toContain("Füllwörter");
    expect(text).toContain("ähm");
  });

  it("nennt keinen Zielwert für das Tempo", () => {
    const text = describeSpeech(analyseSpeech("eins zwei drei vier fünf sechs sieben", 7000));
    expect(text).not.toMatch(/zu schnell|zu langsam|optimal|ideal/);
  });

  it("nennt ein einzelnes Füllwort in der Einzahl", () => {
    expect(describeSpeech(analyseSpeech("Ähm, wie lange machen Sie das schon?", 5000))).toContain("1 Füllwort (");
  });

  it("macht aus einer langen Pause kein Sprechtempo", () => {
    const stats = analyseSpeech("Guten Tag, was machen Sie beruflich", 30 * 60_000);
    expect(stats.wordsPerMinute).toBeNull();
    expect(describeSpeech(stats)).toBeNull();
  });
});

describe("joinTranscripts", () => {
  it("verbindet Stücke mit genau einem Leerzeichen", () => {
    expect(joinTranscripts(["Guten Tag", " ganz schön voll ", "", "hier"])).toBe(
      "Guten Tag ganz schön voll hier",
    );
  });

  it("schreibt wiederholt gelieferte Stücke nur einmal", () => {
    expect(joinTranscripts(["guten", "guten Tag", "Guten Tag zusammen"])).toBe("Guten Tag zusammen");
    expect(joinTranscripts(["Hallo.", "ist hier", "ist hier frei"])).toBe("Hallo. ist hier frei");
  });

  it("hält Wörter mit gleichem Anfang auseinander", () => {
    expect(joinTranscripts(["in", "interessant"])).toBe("in interessant");
  });
});
