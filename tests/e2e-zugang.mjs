/**
 * Der Zugangsschutz am laufenden Worker, nicht nur als Funktion.
 *
 *   npm run e2e:zugang      (nach npm run build, startet eigene Server)
 *
 * Er ist das Einzige zwischen den persönlichen Daten und dem offenen Netz. Die
 * Unit-Tests prüfen die Regel, dieser Test, dass worker.ts sie auch anwendet.
 */
import { raeumeAuf, starteServer } from "./server.mjs";

const CODE = "nur-ein-testcode-123";
const results = [];
let failures = 0;

async function step(name, fn) {
  try {
    await fn();
    results.push(`OK   ${name}`);
  } catch (error) {
    results.push(`FAIL ${name}: ${String(error.message).split("\n")[0]}`);
    failures += 1;
  }
}

function gleich(ist, soll, was) {
  if (ist !== soll) throw new Error(`${was}: erwartet ${soll}, bekommen ${ist}`);
}

/** Eigener Server mit genau diesen Werten und einer leeren Datenbank. */
async function mitServer(port, werte, work) {
  const server = await starteServer(port, werte);
  await work((pfad, init) => fetch(server.base + pfad, { redirect: "manual", ...init }));
}

const PRIVAT = ["/", "/daten", "/missions", "/train/ses_x", "/api/export", "/api/health", "//daten", "/login/../daten", "/%64aten"];

await Promise.all([
  mitServer(3211, {}, async (hole) => {
    await step("Ohne Code bleibt alles geschlossen, mit Anleitung", async () => {
      for (const pfad of [...PRIVAT, "/login"]) {
        const res = await hole(pfad);
        gleich(res.status, 503, pfad);
        if (!(await res.text()).includes("wrangler secret put APP_ACCESS_CODE")) throw new Error(pfad);
      }
      gleich((await hole("/api/sessions/ses_x/weg", { method: "POST", body: "{}" })).status, 503, "Weg");
    });
  }),
  mitServer(3212, { APP_ACCESS_CODE: CODE }, async (hole) => {
    await step("Mit Code führt jede Seite zur Anmeldung", async () => {
      for (const pfad of PRIVAT) {
        const res = await hole(pfad);
        gleich(res.status, 307, pfad);
        if (!res.headers.get("location").startsWith("/login")) throw new Error(pfad);
      }
      for (const route of ["weg", "rueckfrage"]) {
        gleich((await hole(`/api/sessions/ses_x/${route}`, { method: "POST", body: "{}" })).status, 401, route);
      }
      gleich((await hole("/daten", { method: "POST", body: "x" })).status, 307, "Server Action");
      gleich((await hole("/daten", { headers: { cookie: "access=falsch" } })).status, 307, "Falsches Cookie");
    });
    await step("Anmeldeseite und Dateien zum Installieren sind frei", async () => {
      for (const pfad of ["/login", "/manifest.webmanifest", "/sw.js", "/offline.html", "/icon-192.png"]) {
        gleich((await hole(pfad)).status, 200, pfad);
      }
    });
    await step("Ohne Anmeldung nur lesen, keine Server Action, keine riesige Anfrage", async () => {
      for (const pfad of ["/login", "/offline.html", "/manifest.webmanifest", "/_next/static/x.js"]) {
        const res = await hole(pfad, { method: "POST", headers: { "next-action": "40ab" }, body: "x" });
        gleich(res.status, 405, pfad);
      }
      const gross = new URLSearchParams({ code: "x".repeat(60_000) });
      gleich((await hole("/api/login", { method: "POST", body: gross })).status, 413, "Riesige Anmeldung");
    });
    await step("Falscher Code: kein Cookie. Richtiger Code: Zugang", async () => {
      const anmelden = (code) =>
        hole("/api/login", { method: "POST", body: new URLSearchParams({ code, weiter: "/daten" }) });
      const falsch = await anmelden("falsch");
      gleich(falsch.status, 303, "Falscher Code");
      gleich(falsch.headers.get("set-cookie"), null, "Cookie bei falschem Code");

      const richtig = await anmelden(CODE);
      gleich(richtig.headers.get("location"), "/daten", "Ziel");
      const cookie = richtig.headers.get("set-cookie");
      for (const teil of ["HttpOnly", "Secure", "SameSite=lax"]) {
        if (!cookie.toLowerCase().includes(teil.toLowerCase())) throw new Error(`${teil} fehlt`);
      }
      if (cookie.includes(CODE)) throw new Error("Der Code selbst steht im Cookie");
      const seite = await hole("/login", { headers: { cookie: cookie.split(";")[0] } });
      gleich(seite.status, 200, "Seite mit Cookie");
      // Die Datenbank dieses Servers ist leer: 503 kommt von der App, nicht vom Zugang.
      const health = await (await hole("/api/health", { headers: { cookie: cookie.split(";")[0] } })).json();
      gleich(health.checks.zugangsschutz.ok, true, "Zugangsschutz laut App");
      if (!/npm run seed/.test(health.checks.datenbank.problem)) throw new Error("Leere Datenbank wird nicht erklärt");
      // Der Key ist freiwillig (E90). Fehlt er, steht es da, ist aber kein Fehler.
      gleich(health.checks.ai.ok, true, "KI ohne Key");
      if (!/GEMINI_API_KEY/.test(health.checks.ai.hinweis)) throw new Error("Fehlender Key wird nicht gemeldet");
    });
  }),
  mitServer(3213, { APP_ACCESS_CODE: CODE }, async (hole) => {
    await step("Raten wird gebremst, bei der Anmeldung und beim Cookie", async () => {
      const ziele = await Promise.all(
        Array.from({ length: 30 }, async (_, i) => {
          const res = await hole("/api/login", { method: "POST", body: new URLSearchParams({ code: `falsch${i}` }) });
          return res.headers.get("location");
        }),
      );
      gleich(ziele.filter((z) => z === "/login?fehler=1").length, 10, "Geprüfte Codes");
      gleich(ziele.filter((z) => z === "/login?fehler=zuviel").length, 20, "Abgewiesene Codes");
      for (let i = 0; i < 10; i++) await hole("/daten", { headers: { cookie: `access=geraten${i}` } });
      gleich((await hole("/daten", { headers: { cookie: "access=noch-eins" } })).status, 429, "Cookie");
    });
  }),
]).catch((error) => {
  results.push(`FAIL Start: ${error.message}`);
  failures += 1;
});

await raeumeAuf();
console.log(results.join("\n"));
console.log(`\n${results.length - failures} von ${results.length} bestanden.`);
process.exit(failures > 0 ? 1 : 0);
