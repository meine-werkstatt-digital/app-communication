/** Der Zugangsschutz im Betrieb, mit gesetztem Code. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync } from "node:fs";
import { POST as login } from "../../../app/api/login/route";
import manifest from "../../../app/manifest";
import { returnPath } from "../../lib/access";
import { zugang } from "../../lib/zugang";

const CODE = "nur-ein-testcode";
const get = (path: string, headers: Record<string, string> = {}) =>
  zugang(new Request(`http://localhost:3000${path}`, { headers }));

beforeEach(() => vi.stubEnv("APP_ACCESS_CODE", CODE));
afterEach(() => vi.unstubAllEnvs());

describe("Zugang mit Zugangscode", () => {
  it("gibt frei, was der Browser zum Installieren ohne Cookie holt", async () => {
    const icons = (manifest().icons ?? []).map((i) => i.src);
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) expect(existsSync(`public${icon}`)).toBe(true);
    for (const path of ["/sw.js", "/manifest.webmanifest", "/offline.html", "/apple-icon-180.png", ...icons]) {
      expect(await get(path), path).toBeNull();
    }
  });

  it("schützt alles Persönliche weiter", async () => {
    for (const path of ["/", "/daten", "/api/export", "/api/health", "/daten/sw.js", "/icon-192.png/../daten"]) {
      const res = await get(path);
      expect(res?.status, path).toBe(307);
      expect(res?.headers.get("location"), path).toContain("/login");
    }
  });

  it("merkt sich die Seite für die Zeit nach der Anmeldung", async () => {
    const ziel = async (path: string) => {
      const res = await get(path);
      return new URL(res?.headers.get("location") ?? "", "http://x").searchParams.get("weiter");
    };
    expect(await ziel("/train/ses_x/feedback")).toBe("/train/ses_x/feedback");
    expect(await ziel("/missions?vorlage=mi_1&ort=Halle%202")).toBe("/missions?vorlage=mi_1&ort=Halle+2");
    expect(await ziel("/")).toBeNull();
    expect(await ziel("/api/export")).toBeNull();
  });

  it("antwortet dem Chat mit einem Status statt mit der Anmeldeseite", async () => {
    expect((await get("/api/sessions/ses_x/turn"))?.status).toBe(401);
  });
});

describe("Zugang ohne Code", () => {
  const ohne = (env: Record<string, string | undefined>, path = "/") =>
    zugang(new Request(`https://app.example${path}`), env);

  it("bleibt geschlossen und sagt, was zu tun ist", async () => {
    for (const env of [{}, { APP_ACCESS_CODE: "" }, { APP_ACCESS_CODE: " " }]) {
      for (const path of ["/", "/login", "/api/export", "/api/sessions/ses_x/turn"]) {
        const res = await ohne(env, path);
        expect(res?.status, path).toBe(503);
        expect(await res?.text()).toContain("wrangler secret put APP_ACCESS_CODE");
      }
    }
  });

  it("bleibt auch mit einem zu kurzen Code geschlossen und nennt den Grund", async () => {
    for (const code of ["1234", "fuenfzehnzeiche", "   kurz mit Rand   "]) {
      const res = await ohne({ APP_ACCESS_CODE: code, OHNE_ZUGANGSCODE: "1" });
      expect(res?.status, code).toBe(503);
      const html = await res?.text();
      expect(html).toContain("zu kurz");
      expect(html).not.toContain(code);
    }
    expect((await ohne({ APP_ACCESS_CODE: "sechzehn-zeichen" }))?.status).toBe(307);
  });

  it("öffnet nur auf ausdrückliche Ansage, und ein Code geht immer vor", async () => {
    expect(await ohne({ OHNE_ZUGANGSCODE: "1" })).toBeNull();
    expect((await ohne({ OHNE_ZUGANGSCODE: "ja" }))?.status).toBe(503);
    expect((await ohne({ OHNE_ZUGANGSCODE: "1", APP_ACCESS_CODE: CODE }))?.status).toBe(307);
  });
});

describe("Anmeldung", () => {
  const send = (code: string, weiter?: string) =>
    login(
      new Request("http://localhost:3000/api/login", {
        method: "POST",
        body: new URLSearchParams({ code, ...(weiter ? { weiter } : {}) }),
      }),
    );

  it("leitet relativ weiter, damit es auch hinter einem Proxy stimmt", async () => {
    const ok = await send(CODE);
    expect(ok.status).toBe(303);
    expect(ok.headers.get("location")).toBe("/");
    const cookie = (ok.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    expect(cookie).toMatch(/^access=[0-9a-f]{64}$/);
    expect(await get("/daten", { cookie })).toBeNull();
  });

  it("weist einen falschen Code ab und setzt kein Cookie", async () => {
    const no = await send("falsch");
    expect(no.headers.get("location")).toBe("/login?fehler=1");
    expect(no.headers.get("set-cookie")).toBeNull();
  });

  it("führt zurück auf die offene Seite, auch nach einem Fehlversuch", async () => {
    expect((await send(CODE, "/train/ses_x")).headers.get("location")).toBe("/train/ses_x");
    expect((await send("falsch", "/train/ses_x")).headers.get("location")).toBe(
      "/login?fehler=1&weiter=%2Ftrain%2Fses_x",
    );
  });

  it("führt nie auf eine fremde Adresse", () => {
    for (const raw of [
      "https://boese.example", "//boese.example", "/\\boese.example", "/\t/boese.example",
      "/.//boese.example", "/x/..//boese.example", "javascript:alert(1)", "/login", "/api/export", "", null,
    ]) {
      expect(returnPath(raw), String(raw)).toBe("/");
    }
  });
});
