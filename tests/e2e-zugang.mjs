/**
 * Der Zugangsschutz am laufenden Worker, nicht nur als Funktion.
 *
 *   npm run e2e:zugang      (nach npm run build, startet eigene Server)
 *
 * Er ist das Einzige zwischen den persönlichen Daten und dem offenen Netz. Die
 * Unit-Tests prüfen die Regel, dieser Test, dass worker.ts sie auch anwendet.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CODE = "nur-ein-testcode-123";
const dir = mkdtempSync(join(tmpdir(), "zugang-"));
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

/** Startet den gebauten Worker mit genau diesen Werten und einer leeren Datenbank. */
async function mitServer(port, werte, work) {
  const env = join(dir, `${port}.vars`);
  writeFileSync(env, Object.entries(werte).map(([k, v]) => `${k}=${v}\n`).join("") || "\n");
  const server = spawn(
    process.execPath,
    ["node_modules/wrangler/bin/wrangler.js", "dev", "--port", port, "--inspector-port", port + 1000, "--env-file", env, "--persist-to", join(dir, String(port))],
    { stdio: "ignore", env: { ...process.env, CI: "1" } },
  );
  const base = `http://localhost:${port}`;
  try {
    for (let i = 0; ; i++) {
      if (await fetch(base, { redirect: "manual" }).catch(() => null)) break;
      if (i > 60) throw new Error("Server startet nicht. Vorher npm run build.");
      await new Promise((r) => setTimeout(r, 500));
    }
    const hole = (pfad, init) => fetch(base + pfad, { redirect: "manual", ...init });
    await work(hole);
  } finally {
    server.kill("SIGINT");
  }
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
      gleich((await hole("/api/sessions/ses_x/turn", { method: "POST", body: "{}" })).status, 503, "Zug");
    });
  }),
  mitServer(3212, { APP_ACCESS_CODE: CODE }, async (hole) => {
    await step("Mit Code führt jede Seite zur Anmeldung", async () => {
      for (const pfad of PRIVAT) {
        const res = await hole(pfad);
        gleich(res.status, 307, pfad);
        if (!res.headers.get("location").startsWith("/login")) throw new Error(pfad);
      }
      gleich((await hole("/api/sessions/ses_x/evaluate")).status, 401, "Abfrage");
      gleich((await hole("/daten", { method: "POST", body: "x" })).status, 307, "Server Action");
      gleich((await hole("/daten", { headers: { cookie: "access=falsch" } })).status, 307, "Falsches Cookie");
    });
    await step("Anmeldeseite und Dateien zum Installieren sind frei", async () => {
      for (const pfad of ["/login", "/manifest.webmanifest", "/sw.js", "/offline.html", "/icon-192.png"]) {
        gleich((await hole(pfad)).status, 200, pfad);
      }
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
      gleich(health.checks.ai.ok, false, "Fehlender Key wird gemeldet");
    });
  }),
]).catch((error) => {
  results.push(`FAIL Start: ${error.message}`);
  failures += 1;
});

rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
console.log(results.join("\n"));
console.log(`\n${results.length - failures} von ${results.length} bestanden.`);
process.exit(failures > 0 ? 1 : 0);
