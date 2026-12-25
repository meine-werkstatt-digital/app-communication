/**
 * Tests für die Anbieterauswahl und den Abbruchfall bei Gemini.
 *
 * Beides ist Logik, die genau dann wichtig wird, wenn etwas schiefgeht:
 * ein falsch gesetzter Anbieter im Deployment, oder eine Figur, die dem
 * Sicherheitsfilter zu unangenehm wird. Beides ohne Netz prüfbar.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveProviderId } from "../providers";
import { anthropicProvider } from "../providers/anthropic";
import { assertUsable, geminiProvider } from "../providers/gemini";
import { ModelRefusedError } from "../providers/types";

describe("resolveProviderId", () => {
  it("folgt AI_PROVIDER, wenn gesetzt", () => {
    expect(resolveProviderId({ AI_PROVIDER: "anthropic" })).toBe("anthropic");
    expect(resolveProviderId({ AI_PROVIDER: "gemini" })).toBe("gemini");
  });

  it("ignoriert Gross- und Kleinschreibung und Leerzeichen", () => {
    expect(resolveProviderId({ AI_PROVIDER: " Anthropic " })).toBe("anthropic");
  });

  it("uebergeht einen vorhandenen Key des anderen Anbieters", () => {
    // Wer AI_PROVIDER setzt, meint es so. Ein herumliegender zweiter Key darf
    // die Entscheidung nicht stillschweigend umdrehen.
    expect(
      resolveProviderId({ AI_PROVIDER: "anthropic", GEMINI_API_KEY: "x" }),
    ).toBe("anthropic");
  });

  it("faellt bei unbekanntem Wert auf die Keys zurueck", () => {
    expect(
      resolveProviderId({ AI_PROVIDER: "openai", ANTHROPIC_API_KEY: "x" }),
    ).toBe("anthropic");
  });

  it("nimmt ohne AI_PROVIDER den Anbieter, fuer den ein Key da ist", () => {
    expect(resolveProviderId({ GEMINI_API_KEY: "x" })).toBe("gemini");
    expect(resolveProviderId({ ANTHROPIC_API_KEY: "x" })).toBe("anthropic");
    expect(resolveProviderId({ ANTHROPIC_AUTH_TOKEN: "x" })).toBe("anthropic");
  });

  it("gibt bei zwei Keys Gemini den Vorrang", () => {
    expect(
      resolveProviderId({ GEMINI_API_KEY: "x", ANTHROPIC_API_KEY: "y" }),
    ).toBe("gemini");
  });

  it("hat auch ohne jeden Key eine Antwort", () => {
    expect(resolveProviderId({})).toBe("gemini");
  });

  it("waehlt den Fake-Anbieter nur auf ausdrueckliche Ansage", () => {
    expect(resolveProviderId({ AI_PROVIDER: "fake" })).toBe("fake");
  });

  it("faellt niemals von selbst auf den Fake-Anbieter zurueck", () => {
    // Der wichtigste Test dieser Datei. Ein Betrieb, der unbemerkt
    // Textbausteine statt Modellantworten liefert, waere schlimmer als einer,
    // der mit fehlendem Key ehrlich stehenbleibt.
    for (const env of [{}, { GEMINI_API_KEY: "" }, { AI_PROVIDER: "" }, { AI_PROVIDER: "faker" }]) {
      expect(resolveProviderId(env)).not.toBe("fake");
    }
  });
});

describe("assertUsable", () => {
  it("laesst eine normal beendete Antwort durch", () => {
    expect(() => assertUsable("STOP", "Simulation")).not.toThrow();
  });

  it("laesst einen noch laufenden Strom durch", () => {
    // Zwischenstuecke tragen gar keinen Grund.
    expect(() => assertUsable(undefined, "Simulation")).not.toThrow();
  });

  it("laesst eine abgeschnittene Antwort durch", () => {
    // MAX_TOKENS heisst zu lang, nicht zurueckgehalten. Der Text bis dahin ist
    // brauchbar, und ein Abbruch hier waere schlechter als ein kurzer Satz.
    expect(() => assertUsable("MAX_TOKENS", "Simulation")).not.toThrow();
  });

  it("wirft bei zurueckgehaltener Antwort und nennt den Grund", () => {
    expect(() => assertUsable("SAFETY", "Simulation")).toThrow(ModelRefusedError);
    try {
      assertUsable("PROHIBITED_CONTENT", "Bewertung");
    } catch (error) {
      expect((error as ModelRefusedError).reason).toBe("PROHIBITED_CONTENT");
      expect((error as Error).message).toContain("Bewertung");
    }
  });

  it("deckt alle sperrenden Gruende ab, nicht nur SAFETY", () => {
    for (const reason of ["RECITATION", "BLOCKLIST", "SPII", "IMAGE_SAFETY"]) {
      expect(() => assertUsable(reason, "Simulation")).toThrow(ModelRefusedError);
    }
  });
});

describe("Modellnamen aus der Umgebung", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["gemini", geminiProvider],
    ["anthropic", anthropicProvider],
  ])("nimmt bei %s den Standard, wenn die Variable leer aus .dev.vars.example stammt", (_id, bauen) => {
    vi.stubEnv("GEMINI_API_KEY", "nur-test");
    vi.stubEnv("ANTHROPIC_API_KEY", "nur-test");
    vi.stubEnv("MODEL_SIMULATION", "");
    vi.stubEnv("MODEL_EVALUATION", " ");
    const anbieter = bauen();
    expect(anbieter.simulationModel).not.toBe("");
    expect(anbieter.evaluationModel.trim()).not.toBe("");
  });
});
