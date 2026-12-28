/** Anbieterauswahl, Modellname und die Fehlerfälle bei Gemini. Alles ohne Netz. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { hasApiKey, isFake, provider } from "../providers";
import { FAKE_ANTWORT } from "../providers/fake";
import { assertUsable, geminiProvider, STANDARD_MODELL } from "../providers/gemini";
import { ModelRefusedError } from "../providers/types";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** Fängt den Aufruf an Google ab und antwortet selbst. */
function google(antwort: unknown) {
  const aufrufe: Array<{ url: string; body: Record<string, unknown> }> = [];
  vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
    aufrufe.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : {} });
    return new Response(JSON.stringify(antwort), { headers: { "content-type": "application/json" } });
  });
  return aufrufe;
}

const frage = { system: "Regeln", prompt: "Frage" };

describe("Welcher Anbieter gilt", () => {
  it("ist Gemini, auch ohne Key und bei unbekanntem Wert", () => {
    expect(provider({}).id).toBe("gemini");
    expect(provider({ AI_PROVIDER: "" }).id).toBe("gemini");
    expect(provider({ AI_PROVIDER: "irgendwas" }).id).toBe("gemini");
  });

  it("ist nur auf ausdrückliche Ansage die Attrappe", () => {
    // Ein Betrieb, der unbemerkt Testantworten liefert, wäre schlimmer als einer,
    // der sagt, dass ihm der Key fehlt.
    vi.stubEnv("AI_PROVIDER", "");
    expect(isFake()).toBe(false);
    vi.stubEnv("AI_PROVIDER", " Fake ");
    expect(isFake()).toBe(true);
    expect(hasApiKey()).toBe(true);
  });
});

describe("Welches Modell gilt", () => {
  it("ist ohne Angabe das schnelle aus dem kostenlosen Tarif", () => {
    expect(STANDARD_MODELL).toBe("gemini-3.5-flash-lite");
    expect(geminiProvider({}).model).toBe(STANDARD_MODELL);
    // So steht die Zeile in .dev.vars.example.
    expect(geminiProvider({ GEMINI_MODEL: "" }).model).toBe(STANDARD_MODELL);
  });

  it("lässt sich mit GEMINI_MODEL ersetzen und geht so an Google", async () => {
    const aufrufe = google({
      candidates: [{ content: { parts: [{ text: " Frag nach. " }] }, finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 3, thoughtsTokenCount: 4 },
    });
    const ki = geminiProvider({ GEMINI_API_KEY: "test", GEMINI_MODEL: " anderes-modell " });
    expect(await ki.ask(frage)).toEqual({ text: "Frag nach.", usage: { input: 12, output: 7 } });
    expect(aufrufe).toHaveLength(1);
    expect(aufrufe[0]?.url).toContain("models/anderes-modell:generateContent");
  });
});

describe("Wenn Gemini nichts Brauchbares liefert", () => {
  const ki = () => geminiProvider({ GEMINI_API_KEY: "test" });

  it.each([
    ["zurückgehalten", { candidates: [{ finishReason: "SAFETY" }] }],
    ["abgeschnitten", { candidates: [{ content: { parts: [{ text: "Frag" }] }, finishReason: "MAX_TOKENS" }] }],
    ["leer", { candidates: [{ content: { parts: [{ text: " " }] }, finishReason: "STOP" }] }],
  ])("%s ist ein Fehler, keine leere Antwort", async (_name, antwort) => {
    google(antwort);
    await expect(ki().ask(frage)).rejects.toBeInstanceOf(ModelRefusedError);
  });

  it("lässt gewöhnliche Enden durch", () => {
    expect(() => assertUsable("STOP")).not.toThrow();
    expect(() => assertUsable(undefined)).not.toThrow();
  });

  it("nennt ohne Key den Namen der Variable", async () => {
    await expect(geminiProvider({}).ask(frage)).rejects.toThrow("GEMINI_API_KEY");
  });
});

describe("Attrappe", () => {
  it("antwortet ohne Netz und gibt sich als Test zu erkennen", async () => {
    const aufrufe = google({});
    expect((await provider({ AI_PROVIDER: "fake" }).ask(frage)).text).toBe(FAKE_ANTWORT);
    expect(FAKE_ANTWORT).toMatch(/Testantwort/);
    expect(aufrufe).toHaveLength(0);
  });
});
