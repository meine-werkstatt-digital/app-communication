import { describe, expect, it } from "vitest";
import { machineFindings, quoteIsGenuine, withValidReplay } from "../evaluation";
import type { Turn } from "../metrics";

const t = (speaker: "user" | "persona", content: string): Turn => ({ speaker, content });

describe("machineFindings", () => {
  it("meldet Boomerasking als feststehende Tatsache an das Modell", () => {
    const findings = machineFindings([
      t("user", "Wie war Ihr Wochenende?"),
      t("persona", "Ruhig, ich war mit den Kindern im Garten."),
      t("user", "Meins war großartig, ich war nämlich auf einem Konzert."),
    ]);
    expect(findings.join(" ")).toContain("Boomerasking erkannt");
  });

  it("sagt ausdrücklich, wenn keine Frage gestellt wurde", () => {
    const findings = machineFindings([t("user", "Alles klar."), t("persona", "Ja.")]);
    expect(findings.join(" ")).toContain("keine Frage gestellt");
  });

  it("hält eine Frage zur Eröffnung nicht für einen Themenwechsel", () => {
    const text = machineFindings([
      t("user", "Ist hier noch frei?"),
      t("persona", "Ja, klar."),
      t("user", "Danke."),
    ]).join(" ");
    expect(text).toContain("Nach der Eröffnung hat der Nutzer keine Frage mehr gestellt.");
    expect(text).not.toContain("ohne Bezug");
  });

  it("warnt bei zu wenigen Beiträgen vor belastbaren Aussagen", () => {
    const findings = machineFindings([t("user", "Hallo, wie geht es?"), t("persona", "Gut.")]);
    expect(findings.join(" ")).toContain("confidence entsprechend niedrig");
  });

  it("nennt Redeanteil und Selbstoffenbarung in Prozent", () => {
    const joined = machineFindings([
      t("user", "Ich mache das seit zehn Jahren."),
      t("persona", "Interessant."),
    ]).join(" ");
    expect(joined).toMatch(/Redeanteil des Nutzers: \d+ Prozent/);
    expect(joined).toMatch(/\d+ Prozent der Nutzerbeiträge/);
  });
});

describe("quoteIsGenuine", () => {
  const turns: Turn[] = [
    t("user", "Was passiert denn mit Anfragen,\ndie gerade  nicht bedient werden können?"),
    t("persona", "Die bleiben liegen. Ehrlich gesagt zu oft."),
  ];

  it("erkennt ein wörtliches Zitat", () => {
    expect(quoteIsGenuine("Was passiert denn mit Anfragen", turns)).toBe(true);
  });

  it("verzeiht Zeilenumbruch und doppelte Leerzeichen", () => {
    expect(quoteIsGenuine("Anfragen, die gerade nicht bedient werden können?", turns)).toBe(true);
  });

  it("verzeiht typografische Anführungszeichen", () => {
    const mit = [t("user", 'Er sagte „ja" und ging.')];
    expect(quoteIsGenuine('Er sagte "ja" und ging.', mit)).toBe(true);
  });

  it("verwirft eine Paraphrase", () => {
    expect(quoteIsGenuine("Sie fragten nach unbearbeiteten Anfragen", turns)).toBe(false);
  });

  it("verwirft ein Zitat aus dem Mund der Figur", () => {
    // Bewertet wird der Nutzer. Ein Beleg aus der Figur waere kein Beleg.
    expect(quoteIsGenuine("Die bleiben liegen", turns)).toBe(false);
  });

  it("verwirft ein leeres Zitat", () => {
    expect(quoteIsGenuine("   ", turns)).toBe(false);
  });
});

describe("Replay-Punkt", () => {
  const turns = [
    { speaker: "user" as const, content: "Hallo" },
    { speaker: "persona" as const, content: "Tag" },
  ];
  const finding = (replay_from_turn: number | null) => ({
    skill_id: "M1",
    principle_id: "P1",
    observation: "x",
    quote: "Hallo",
    next_step: "y",
    alternative: null,
    confidence: "low" as const,
    score: 5,
    replay_from_turn,
  });

  it("bleibt nur, wenn er auf einen eigenen Beitrag zeigt", () => {
    expect(withValidReplay(finding(0), turns).replay_from_turn).toBe(0);
    expect(withValidReplay(finding(null), turns).replay_from_turn).toBeNull();
    for (const i of [1, 9, -1]) {
      const ohneBeleg = { ...finding(i), quote: "nie gesagt" };
      expect(withValidReplay(ohneBeleg, turns).replay_from_turn).toBeNull();
    }
  });

  it("folgt dem Zitat, wenn das Modell sich verzählt", () => {
    for (const i of [1, 9, -1]) {
      expect(withValidReplay(finding(i), turns).replay_from_turn).toBe(0);
    }
  });
});
