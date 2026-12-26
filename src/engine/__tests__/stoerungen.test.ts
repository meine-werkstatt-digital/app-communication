/** Aussetzer bei Datenbank, Anbieter und unterwegs. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nochmal } from "../../db/nochmal";
import { fehlertext } from "../../lib/fehlertext";
import { anthropicProvider } from "../providers/anthropic";
import { geminiProvider } from "../providers/gemini";

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Bezahlte Ergebnisse speichern", () => {
  it("übersteht zwei Aussetzer, beim dritten gilt der Fehler", async () => {
    const zweimal = vi.fn().mockRejectedValueOnce(new Error("1")).mockRejectedValueOnce(new Error("2")).mockResolvedValue("ok");
    expect(await nochmal(zweimal, [0, 0])).toBe("ok");
    const immer = vi.fn().mockRejectedValue(new Error("D1_ERROR"));
    await expect(nochmal(immer, [0, 0])).rejects.toThrow("D1_ERROR");
    expect(immer).toHaveBeenCalledTimes(3);
  });
});

describe("Was der Nutzer bei einer Ablehnung liest", () => {
  const antwort = (body: string, status: number, typ: string) =>
    fehlertext(new Response(body, { status, headers: { "content-type": typ } }), "Sonst");

  it("zeigt den Satz der App", async () => {
    expect(await antwort("Dieses Gespräch ist beendet.", 409, "text/plain;charset=UTF-8")).toBe(
      "Dieses Gespräch ist beendet.",
    );
  });

  it("zeigt nie eine fremde HTML-Seite", async () => {
    const html = "<!DOCTYPE html><title>Error 1027</title>";
    expect(await antwort(html, 429, "text/html")).toContain("Tagesgrenze");
    expect(await antwort(html, 502, "text/html; charset=UTF-8")).toContain("nicht erreichbar");
    expect(await antwort("", 400, "text/plain")).toBe("Sonst");
  });
});

describe("Modellliste nachschlagen", () => {
  it.each([
    ["Gemini", geminiProvider],
    ["Anthropic", anthropicProvider],
  ])("%s: ein schweigender Anbieter hält /api/health nicht auf", async (_name, anbieter) => {
    vi.stubEnv("GEMINI_API_KEY", "test");
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    vi.stubGlobal("fetch", (_url: unknown, init?: RequestInit) =>
      new Promise((_, reject) =>
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))),
      ),
    );
    const kurz = AbortSignal.timeout(30);
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(kurz);
    const ergebnis = await anbieter().verifyModels();
    expect(ergebnis.ok).toBe(false);
    expect(ergebnis.detail).toContain("nicht abrufbar");
  }, 3000);
});
