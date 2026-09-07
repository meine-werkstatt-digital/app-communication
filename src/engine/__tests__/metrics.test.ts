import { describe, expect, it } from "vitest";
import {
  computeMetrics,
  detectBoomerasking,
  followUpRatio,
  questions,
  referencesPrevious,
  selfDisclosureRate,
  talkShare,
  type Turn,
} from "../metrics";

const t = (speaker: "user" | "persona", content: string): Turn => ({ speaker, content });

describe("questions", () => {
  it("erkennt Fragezeichen", () => {
    expect(questions("Schön hier. Waren Sie letztes Jahr auch da?")).toEqual([
      "Waren Sie letztes Jahr auch da?",
    ]);
  });

  it("erkennt deutsche Fragewörter ohne Fragezeichen", () => {
    expect(questions("Wie lange machen Sie das schon")).toHaveLength(1);
  });

  it("hält Aussagesätze heraus", () => {
    expect(questions("Ich mache das seit zehn Jahren.")).toHaveLength(0);
  });
});

describe("referencesPrevious", () => {
  it("erkennt wörtliches Aufgreifen", () => {
    expect(
      referencesPrevious(
        "Wie lange dauert das Angebotschreiben denn abends?",
        "Ich sitze abends noch am Angebotschreiben.",
      ),
    ).toBe(true);
  });

  it("erkennt einen Themenwechsel", () => {
    expect(
      referencesPrevious(
        "Wie viele Mitarbeiter haben Sie?",
        "Ich sitze abends noch am Angebotschreiben.",
      ),
    ).toBe(false);
  });

  it("wertet reine Funktionswörter nicht als Bezug", () => {
    expect(referencesPrevious("Und was ist mit dem?", "Das ist so und so.")).toBe(false);
  });
});

describe("followUpRatio", () => {
  it("zählt Anschlussfragen gegen Themenwechselfragen", () => {
    const turns = [
      t("user", "Waren Sie zum ersten Mal hier?"),
      t("persona", "Nein, ich komme jedes Jahr wegen der Zulieferer."),
      t("user", "Welche Zulieferer sind für Sie interessant?"),
      t("persona", "Vor allem Beschlaghersteller."),
      t("user", "Wie viele Mitarbeiter haben Sie?"),
    ];
    const r = followUpRatio(turns);
    expect(r.totalQuestions).toBe(3);
    expect(r.followUpQuestions).toBe(1);
    expect(r.ratio).toBeCloseTo(1 / 3);
    expect(r.topicSwitchExamples).toContain("Wie viele Mitarbeiter haben Sie?");
  });

  it("erfindet keinen Wert, wenn keine Frage gestellt wurde", () => {
    expect(followUpRatio([t("user", "Alles klar.")]).ratio).toBeNull();
  });
});

describe("detectBoomerasking", () => {
  it("erkennt das Muster Frage, Antwort, unverbundener Selbstbezug", () => {
    const turns = [
      t("user", "Wie war Ihr Wochenende?"),
      t("persona", "Ganz ruhig, ich war mit den Kindern im Garten."),
      t("user", "Meins war großartig, ich war nämlich auf einem Konzert in Leipzig."),
    ];
    const found = detectBoomerasking(turns);
    expect(found).toHaveLength(1);
    expect(found[0].question).toBe("Wie war Ihr Wochenende?");
    expect(found[0].offendingTurn).toBe(2);
  });

  it("wertet echtes Anknüpfen nicht als Boomerasking", () => {
    const turns = [
      t("user", "Wie war Ihr Wochenende?"),
      t("persona", "Ganz ruhig, ich war mit den Kindern im Garten."),
      t("user", "Garten klingt gut. Was haben Sie denn im Garten gemacht?"),
    ];
    expect(detectBoomerasking(turns)).toHaveLength(0);
  });

  it("wertet eine reine Rückfrage ohne Selbstbezug nicht als Boomerasking", () => {
    const turns = [
      t("user", "Wie war Ihr Wochenende?"),
      t("persona", "Ganz ruhig, mit den Kindern."),
      t("user", "Und die Woche davor?"),
    ];
    expect(detectBoomerasking(turns)).toHaveLength(0);
  });
});

describe("talkShare", () => {
  it("berechnet den Redeanteil in Zeichen", () => {
    const r = talkShare([t("user", "aaaa"), t("persona", "bbbbbbbbbbbb")]);
    expect(r.userChars).toBe(4);
    expect(r.personaChars).toBe(12);
    expect(r.share).toBeCloseTo(0.25);
  });

  it("gibt null für ein leeres Gespräch zurück", () => {
    expect(talkShare([]).share).toBeNull();
  });
});

describe("selfDisclosureRate", () => {
  it("erkennt Beiträge über sich selbst", () => {
    const turns = [
      t("user", "Ich komme aus Leipzig und mache das seit zehn Jahren."),
      t("user", "Wie lange sind Sie schon dabei?"),
    ];
    expect(selfDisclosureRate(turns)).toBeCloseTo(0.5);
  });

  it("gibt null zurück, wenn der Nutzer nichts gesagt hat", () => {
    expect(selfDisclosureRate([t("persona", "Hallo.")])).toBeNull();
  });
});

describe("computeMetrics", () => {
  it("liefert für ein reines Interview-Gespräch niedrige Selbstoffenbarung", () => {
    const turns = [
      t("user", "Was machen Sie beruflich?"),
      t("persona", "Ich habe eine Tischlerei."),
      t("user", "Wie viele Mitarbeiter?"),
      t("persona", "Acht."),
      t("user", "Und seit wann?"),
    ];
    const m = computeMetrics(turns);
    expect(m.userTurnCount).toBe(3);
    expect(m.selfDisclosureRate).toBe(0);
    expect(m.followUp.ratio).toBeLessThan(0.5);
  });
});
