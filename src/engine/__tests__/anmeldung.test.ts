import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../../app/api/login/route";
import { accessToken } from "@/lib/access";
import { zugang } from "@/lib/zugang";
import { formular } from "./testdatenbank";

const CODE = "ein-langer-erfundener-code";

beforeEach(() => {
  vi.stubEnv("APP_ACCESS_CODE", CODE);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const melde = (felder: Record<string, string>, origin = "https://app.example") =>
  POST(
    new Request("https://app.example/api/login", {
      method: "POST",
      body: formular(felder),
      headers: { origin },
    }),
  );

describe("Anmeldung", () => {
  it("führt mit dem richtigen Code zurück auf die offene Seite", async () => {
    // Handytastaturen hängen gern ein Leerzeichen an.
    const antwort = await melde({ code: `${CODE} `, weiter: "/missions?vorlage=mi_1" });
    expect(antwort.status).toBe(303);
    expect(antwort.headers.get("location")).toBe("/missions?vorlage=mi_1");
  });

  it("setzt ein Cookie, das die App danach annimmt und das den Code nicht verrät", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const cookie = (await melde({ code: CODE })).headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`access=${await accessToken(CODE)}`);
    expect(cookie).not.toContain(CODE);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=lax/i);

    const seite = new Request("https://app.example/daten", { headers: { cookie: String(cookie.split(";")[0]) } });
    expect(await zugang(seite, { APP_ACCESS_CODE: CODE })).toBeNull();
  });

  it("weist einen falschen Code ab und merkt sich das Ziel", async () => {
    const antwort = await melde({ code: "falsch", weiter: "/reflect" });
    expect(antwort.headers.get("location")).toBe("/login?fehler=1&weiter=%2Freflect");
    expect(antwort.headers.get("set-cookie")).toBeNull();
  });

  it("lässt ohne eingerichteten Code niemanden hinein, auch nicht mit leerem Feld", async () => {
    vi.stubEnv("APP_ACCESS_CODE", "");
    const antwort = await melde({ code: "" });
    expect(antwort.headers.get("location")).toBe("/login?fehler=1");
    expect(antwort.headers.get("set-cookie")).toBeNull();
  });

  it("schickt nie auf eine fremde Seite", async () => {
    const antwort = await melde({ code: CODE, weiter: "//boese.example" });
    expect(antwort.headers.get("location")).toBe("/");
  });

  it("sagt ohne https, woran es liegt, statt das Cookie still zu verlieren", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect((await melde({ code: CODE }, "http://app.example")).headers.get("location")).toBe("/login?fehler=https");
    expect((await melde({ code: CODE }, "http://localhost:8787")).headers.get("location")).toBe("/");
  });
});
