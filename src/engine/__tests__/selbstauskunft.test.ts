import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../../app/api/health/route";
import { mitInhalt, testdatenbank, type Testdatenbank } from "./testdatenbank";

let t: Testdatenbank;
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => ({ env: { DB: t.d1 } }) }));

const CODE = "ein-langer-erfundener-code";

beforeEach(() => {
  t = testdatenbank();
  mitInhalt(t);
  vi.stubEnv("APP_ACCESS_CODE", CODE);
  vi.stubEnv("AI_PROVIDER", "");
  vi.stubEnv("GEMINI_API_KEY", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

type Auskunft = { ok: boolean; checks: Record<string, { ok: boolean; problem?: string; hinweis?: string }> };
async function frage(): Promise<Auskunft & { status: number; text: string }> {
  const antwort = await GET();
  const text = await antwort.text();
  return { ...(JSON.parse(text) as Auskunft), status: antwort.status, text };
}

describe("Selbstauskunft /api/health", () => {
  it("ist ohne Key in Ordnung, denn das Training braucht keinen", async () => {
    const { ok, status, checks, text } = await frage();
    expect([ok, status]).toEqual([true, 200]);
    expect(checks.ai?.hinweis).toContain("GEMINI_API_KEY fehlt");
    expect(text).not.toContain(CODE);
  });

  it("meldet Testantworten der KI immer als Fehler", async () => {
    vi.stubEnv("AI_PROVIDER", "fake");
    const { ok, status, checks } = await frage();
    expect([ok, status, checks.ai?.ok]).toEqual([false, 503, false]);
  });

  it("meldet eine leere Wissensbasis und fehlende Tabellen mit dem nächsten Schritt", async () => {
    t.run("delete from dialogs");
    expect((await frage()).checks.wissensbasis?.problem).toContain("npm run deploy");
    t.run("drop table scenarios");
    const { ok, checks } = await frage();
    expect(ok).toBe(false);
    expect(checks.datenbank?.problem).toContain("Tabellen fehlen");
  });

  it("meldet eine offene App", async () => {
    vi.stubEnv("APP_ACCESS_CODE", "");
    const { ok, checks } = await frage();
    expect([ok, checks.zugangsschutz?.ok]).toEqual([false, false]);
  });
});
