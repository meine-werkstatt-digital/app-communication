import { describe, expect, it } from "vitest";
import { describeUsage, formatTokens, summarize } from "@/lib/usage";

describe("summarize", () => {
  it("summiert gemeldete Werte", () => {
    const s = summarize([
      { inputTokens: 100, outputTokens: 20 },
      { inputTokens: 300, outputTokens: 50 },
    ]);
    expect(s).toEqual({ gemessen: 2, ohneAngabe: 0, input: 400, output: 70 });
  });

  it("zaehlt Aufrufe ohne Angabe getrennt, statt sie als null zu verbuchen", () => {
    // "Der Anbieter hat nichts gemeldet" und "null Tokens" sind verschiedene
    // Aussagen. Wer sie vermischt, zeigt eine zu niedrige Summe als Tatsache.
    const s = summarize([
      { inputTokens: null, outputTokens: null },
      { inputTokens: 100, outputTokens: 10 },
    ]);
    expect(s.gemessen).toBe(1);
    expect(s.ohneAngabe).toBe(1);
    expect(s.input).toBe(100);
  });

  it("nimmt einen halb gemeldeten Aufruf als gemessen", () => {
    const s = summarize([{ inputTokens: 100, outputTokens: null }]);
    expect(s.gemessen).toBe(1);
    expect(s.output).toBe(0);
  });

  it("kommt mit einer leeren Liste zurecht", () => {
    expect(summarize([])).toEqual({ gemessen: 0, ohneAngabe: 0, input: 0, output: 0 });
  });
});

describe("formatTokens", () => {
  it("laesst kleine Zahlen stehen", () => {
    expect(formatTokens(842)).toBe("842");
  });

  it("kuerzt Tausender", () => {
    expect(formatTokens(12500)).toBe("12,5 Tausend");
  });

  it("kuerzt Millionen", () => {
    expect(formatTokens(2_340_000)).toBe("2,34 Millionen");
  });

  it("springt an der Grenze sauber um", () => {
    expect(formatTokens(999)).toBe("999");
    expect(formatTokens(1000)).toBe("1,0 Tausend");
    expect(formatTokens(999_949)).toBe("999,9 Tausend");
    expect(formatTokens(999_950)).toBe("1,00 Millionen");
  });
});

describe("describeUsage", () => {
  it("sagt, wenn noch gar nichts passiert ist", () => {
    expect(describeUsage(summarize([]))).toMatch(/Noch keine/);
  });

  it("unterscheidet fehlende Meldung von Nullverbrauch", () => {
    const text = describeUsage(summarize([{ inputTokens: null, outputTokens: null }]));
    expect(text).toMatch(/keinen Verbrauch gemeldet/);
    expect(text).not.toMatch(/^0 /);
  });

  it("nennt die Zahl der Aufrufe ohne Angabe, statt sie zu verschweigen", () => {
    const text = describeUsage(
      summarize([
        { inputTokens: 100, outputTokens: 10 },
        { inputTokens: null, outputTokens: null },
      ]),
    );
    expect(text).toMatch(/1 weitere Anfrage hat/);
  });

  it("nennt eine einzelne Anfrage in der Einzahl", () => {
    const text = describeUsage(summarize([{ inputTokens: 120, outputTokens: 40 }]));
    expect(text).toBe("1 Anfrage an die KI: 120 Tokens hinein, 40 hinaus.");
  });
});
