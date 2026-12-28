/** Der ganze Weg vor der App: Zugang, Bremse, Größe, Störungen. Die App ist hier eine Attrappe. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "../../../app/api/login/route";
import { accessToken } from "../../lib/access";
import { Bremse } from "../../lib/bremse";
import { eingang, weiterreichen } from "../../lib/eingang";

const CODE = "nur-ein-testcode-123";
const env = { APP_ACCESS_CODE: CODE };
const app = vi.fn(async (request: Request) =>
  new URL(request.url).pathname === "/api/login" ? login(request) : new Response("App"),
);
let bremse: Bremse;

const ruf = (pfad: string, init: RequestInit = {}) =>
  eingang(new Request(`https://app.example${pfad}`, init), app, env, bremse);
const anmelden = (code: string, ip = "203.0.113.7") =>
  ruf("/api/login", {
    method: "POST",
    headers: { "cf-connecting-ip": ip },
    body: new URLSearchParams({ code }),
  });
const mitCookie = (wert: string) =>
  ruf("/daten", { headers: { cookie: `access=${wert}`, "cf-connecting-ip": "203.0.113.7" } });

beforeEach(() => {
  vi.stubEnv("APP_ACCESS_CODE", CODE);
  vi.spyOn(console, "error").mockImplementation(() => {});
  app.mockClear();
  bremse = new Bremse();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Raten von Zugangscodes", () => {
  it("lässt zehn Versuche zu, danach auch den richtigen Code nicht", async () => {
    for (let i = 0; i < 10; i++) {
      expect((await anmelden(`falsch${i}`)).headers.get("location")).toBe("/login?fehler=1");
    }
    app.mockClear();
    const zu = await anmelden(CODE);
    expect(zu.headers.get("location")).toBe("/login?fehler=zuviel");
    expect(zu.headers.get("set-cookie")).toBeNull();
    expect(app).not.toHaveBeenCalled();
    // Ein anderer Anschluss ist nicht betroffen.
    expect((await anmelden(CODE, "203.0.113.8")).headers.get("set-cookie")).toContain("access=");
  });

  it("zählt gleichzeitige Versuche mit", async () => {
    await Promise.all(Array.from({ length: 50 }, (_, i) => anmelden(`falsch${i}`)));
    expect(app).toHaveBeenCalledTimes(10);
    const cookies = await Promise.all(
      Array.from({ length: 50 }, async (_, i) => mitCookie(await accessToken(`raten${i}`))),
    );
    expect(cookies.filter((r) => r.status === 307)).toHaveLength(10);
  });

  it("überlässt die Weiterleitung dem Browser", async () => {
    await anmelden(CODE);
    expect(app.mock.calls[0]?.[0].redirect).toBe("manual");
  });

  it("beginnt nach einer gelungenen Anmeldung von vorn", async () => {
    for (let i = 0; i < 9; i++) await anmelden(`falsch${i}`);
    expect((await anmelden(CODE)).headers.get("location")).toBe("/");
    expect((await anmelden("falsch")).headers.get("location")).toBe("/login?fehler=1");
  });

  it("bremst auch, wer das Cookie ausrechnet statt sich anzumelden", async () => {
    for (let i = 0; i < 10; i++) expect((await mitCookie(await accessToken(`raten${i}`))).status).toBe(307);
    expect((await mitCookie(await accessToken(CODE))).status).toBe(429);
  });

  it("vertippen am Rechner sperrt das angemeldete Handy im selben Netz nicht", async () => {
    for (let i = 0; i < 12; i++) await anmelden(`falsch${i}`);
    expect(await (await mitCookie(await accessToken(CODE))).text()).toBe("App");
  });

  it("ein altes Cookie sperrt niemanden aus", async () => {
    for (let i = 0; i < 30; i++) await mitCookie(await accessToken("frueherer-code-123"));
    expect(await (await mitCookie(await accessToken(CODE))).text()).toBe("App");
  });
});

describe("Ohne Anmeldung", () => {
  it("nimmt öffentliche Pfade nur lesend an, auch keine Server Action", async () => {
    for (const pfad of ["/login", "/offline.html", "/manifest.webmanifest", "/_next/static/x.js", "/sw.js"]) {
      expect((await ruf(pfad)).status, pfad).toBe(200);
      const res = await ruf(pfad, { method: "POST", headers: { "next-action": "40ab" }, body: "x" });
      expect(res.status, pfad).toBe(405);
    }
    expect(app).toHaveBeenCalledTimes(5);
  });

  it("liest eine riesige Anmeldung nicht zu Ende", async () => {
    let gelesen = 0;
    const endlos = new ReadableStream({
      pull(c) {
        gelesen += 1;
        c.enqueue(new Uint8Array(1024));
      },
    });
    const res = await ruf("/api/login", { method: "POST", body: endlos, duplex: "half" } as RequestInit);
    expect(res.status).toBe(413);
    expect(gelesen).toBeLessThan(10);
    expect(app).not.toHaveBeenCalled();
  });
});

describe("Die App ist gerade nicht da", () => {
  const url = "https://app.example";

  it("versucht Lesen noch einmal", async () => {
    const senden = vi.fn().mockRejectedValueOnce(new Error("reset")).mockResolvedValue(new Response("da"));
    expect(await (await weiterreichen(new Request(`${url}/daten`), senden, 0)).text()).toBe("da");
  });

  it("wiederholt Schreiben nie und antwortet auf Deutsch", async () => {
    const senden = vi.fn().mockRejectedValue(new Error("Durable Object reset because its code was updated."));
    const zug = await weiterreichen(
      new Request(`${url}/api/sessions/ses_x/turn`, { method: "POST", body: "{}" }), senden, 0,
    );
    expect(senden).toHaveBeenCalledTimes(1);
    expect(zug.status).toBe(503);
    expect(zug.headers.get("content-type")).toContain("text/plain");

    const seite = await weiterreichen(new Request(`${url}/daten`), senden, 0);
    expect(senden).toHaveBeenCalledTimes(4);
    const html = await seite.text();
    expect(html).toContain("Noch einmal versuchen");
    expect(html).not.toContain("Durable Object");
  });
});
