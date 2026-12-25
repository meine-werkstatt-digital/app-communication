/** Der Zugangsschutz im Betrieb, mit gesetztem Code. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { existsSync } from "node:fs";
import { POST as login } from "../../../app/api/login/route";
import manifest from "../../../app/manifest";
import { returnPath } from "../../lib/access";
import { proxy } from "../../../proxy";

const CODE = "nur-ein-testcode";
const get = (path: string, headers: Record<string, string> = {}) =>
  proxy(new NextRequest(`http://localhost:3000${path}`, { headers }));
const passes = (res: Response) => res.headers.get("x-middleware-next") === "1";

beforeEach(() => vi.stubEnv("APP_ACCESS_CODE", CODE));
afterEach(() => vi.unstubAllEnvs());

describe("Middleware mit Zugangscode", () => {
  it("gibt frei, was der Browser zum Installieren ohne Cookie holt", async () => {
    const icons = (manifest().icons ?? []).map((i) => i.src);
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) expect(existsSync(`public${icon}`)).toBe(true);
    for (const path of ["/sw.js", "/manifest.webmanifest", "/offline.html", "/apple-icon-180.png", ...icons]) {
      expect(passes(await get(path)), path).toBe(true);
    }
  });

  it("schützt alles Persönliche weiter", async () => {
    for (const path of ["/", "/daten", "/api/export", "/api/health", "/daten/sw.js", "/icon-192.png/../daten"]) {
      const res = await get(path);
      expect(passes(res), path).toBe(false);
      expect(res.headers.get("location"), path).toContain("/login");
    }
  });

  it("merkt sich die Seite für die Zeit nach der Anmeldung", async () => {
    const ziel = async (path: string) => {
      const res = await get(path);
      return new URL(res.headers.get("location") ?? "").searchParams.get("weiter");
    };
    expect(await ziel("/train/ses_x/feedback")).toBe("/train/ses_x/feedback");
    expect(await ziel("/missions?vorlage=mi_1&ort=Halle%202")).toBe("/missions?vorlage=mi_1&ort=Halle+2");
    expect(await ziel("/")).toBeNull();
    expect(await ziel("/api/export")).toBeNull();
  });

  it("antwortet dem Chat mit einem Status statt mit der Anmeldeseite", async () => {
    expect((await get("/api/sessions/ses_x/turn")).status).toBe(401);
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
    const cookie = (ok.headers.get("set-cookie") ?? "").split(";")[0];
    expect(cookie).toMatch(/^access=[0-9a-f]{64}$/);
    expect(passes(await get("/daten", { cookie }))).toBe(true);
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
