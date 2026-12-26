/**
 * So, wie die App bei Cloudflare läuft: mit Zugangscode und Tagesgrenze, und mit
 * allem, was unterwegs schiefgehen kann.
 *
 *   npm run e2e:betrieb   (nach npm run seed und npm run build, startet eigene Server)
 */
import { chromium } from "playwright";
import { pruefeAufHandy } from "./mobil.mjs";
import { raeumeAuf, starteServer } from "./server.mjs";

const CODE = "nur-ein-testcode-123";
/** Darf bei keiner Störung im Serverlog auftauchen. */
const PRIVAT = "Privatwortlaut";
const GRENZE = 6;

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

const [server, zu, kurz] = await Promise.all([
  starteServer(3231, { APP_ACCESS_CODE: CODE, AI_PROVIDER: "fake", KI_ANFRAGEN_PRO_TAG: GRENZE }, { mitInhalt: true }),
  starteServer(3232, {}),
  starteServer(3233, { APP_ACCESS_CODE: "1234" }),
]).catch(async (error) => {
  console.error(error.message);
  await raeumeAuf();
  process.exit(1);
});
process.env.E2E_STATE = server.stand;
const { datenbank } = await import("./datenbank.mjs");

const BASE = server.base;
const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {},
);
const kontext = await browser.newContext({ viewport: { width: 390, height: 844 } });
/** Verstöße gegen die Inhaltsregeln (CSP) meldet der Browser nur in der Konsole. */
const verstoesse = [];
kontext.on("console", (m) => {
  if (/Content Security Policy|Permissions-Policy/i.test(m.text())) verstoesse.push(m.text().slice(0, 160));
});
kontext.on("weberror", (e) => verstoesse.push(e.error().message.slice(0, 160)));
kontext.setDefaultTimeout(10_000);
const page = await kontext.newPage();

const anmelden = async (p, code) => {
  await p.fill("#code", code);
  await p.getByRole("button", { name: "Öffnen" }).click();
  await p.waitForLoadState("networkidle");
};
const gespraech = async (p) => {
  await p.goto(`${BASE}/train`, { waitUntil: "networkidle" });
  await p.locator('form:has(input[value="sc_kaffeeschlange"]) button').first().click();
  await p.waitForURL("**/train/ses_*");
  await p.waitForLoadState("networkidle");
};
const senden = async (p, text) => {
  await p.fill("#beitrag", text);
  await p.getByRole("button", { name: "Senden" }).click();
};
const hinweis = (p, text) => p.getByRole("alert").filter({ hasText: text }).waitFor({ timeout: 8000 });

await step("Anmeldung, geschlossene App und zu kurzer Code passen auf ein Handy", async () => {
  await Promise.all([
    pruefeAufHandy(browser, `${BASE}/login`),
    pruefeAufHandy(browser, `${BASE}/login?fehler=zuviel`),
  ]);
  for (const [s, text] of [[zu, "noch keinen Zugangscode"], [kurz, "zu kurz"]]) {
    await page.goto(s.base);
    await page.getByText(text).waitFor();
    const breite = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (breite > 0) throw new Error(`${text}: ${breite} px Überlauf`);
  }
});

await step("Anmelden im Browser: Fehlversuch erklärt, danach zurück auf die gewünschte Seite", async () => {
  await page.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
  await anmelden(page, "falscher-code-123456");
  await page.getByText("Code stimmt nicht.").waitFor();
  await anmelden(page, `${CODE} `);
  await page.getByRole("heading", { name: "Neue Mission" }).waitFor();
  gleich(new URL(page.url()).pathname, "/missions", "Seite nach der Anmeldung");
});

await step("Doppeltipp auf Starten: ein Gespräch, mit sichtbarer Rückmeldung", async () => {
  await page.goto(`${BASE}/train`, { waitUntil: "networkidle" });
  // Langsamer Server, damit der Zustand dazwischen sichtbar wird.
  await page.route("**/train", async (route) => {
    if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, 700));
    await route.continue();
  });
  const knopf = page.locator('form:has(input[value="sc_kaffeeschlange"]) button').first();
  await knopf.dblclick();
  await page.getByRole("button", { name: "Wird gestartet …" }).waitFor({ timeout: 3000 });
  await page.waitForURL("**/train/ses_*");
  await page.unroute("**/train");
  const daten = await (await page.request.get(`${BASE}/api/export`)).json();
  gleich(daten.sessions.length, 1, "Gespräche");
});

await step("Datenbank lehnt ab: verständliche Meldung, Text bleibt, nichts Privates im Serverlog", async () => {
  await gespraech(page);
  const sql = datenbank();
  const tabellen = ["session_turns", "reflections", "events"];
  try {
    for (const t of tabellen) {
      sql.run(`create trigger stoerung_${t} before insert on ${t} begin select raise(abort, 'Stoerung'); end`);
    }
    await senden(page, `${PRIVAT} im Gespräch`);
    await hinweis(page, "Die Datenbank hat nicht mitgespielt");
    gleich(await page.inputValue("#beitrag"), `${PRIVAT} im Gespräch`, "Text im Feld");

    const p = await kontext.newPage();
    await p.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
    await p.fill("[name=situation]", `${PRIVAT} in der Reflexion`);
    await p.fill("[name=personRole]", "Tischlermeister");
    await p.locator("form:has([name=situation]) button[type=submit]").click();
    await hinweis(p, "Nicht gespeichert");
    await p.goto(`${BASE}/event`, { waitUntil: "networkidle" });
    await p.fill("[name=title]", `${PRIVAT} Messe`);
    await p.fill("[name=eventDate]", new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
    await p.locator("form:has([name=title]) button[type=submit]").click();
    await hinweis(p, "Nicht gespeichert");
    await p.close();
  } finally {
    for (const t of tabellen) sql.run(`drop trigger if exists stoerung_${t}`);
    sql.close();
  }
  const log = server.log();
  if (!log.includes("Stoerung")) throw new Error("Der Fehler steht gar nicht im Log");
  if (log.includes(PRIVAT)) throw new Error("Privater Wortlaut im Serverlog");
});

await step("Kurzer Aussetzer beim Speichern: die bezahlte Antwort geht nicht verloren", async () => {
  await gespraech(page);
  const sql = datenbank();
  try {
    sql.run(`create trigger aussetzer before insert on session_turns when new.speaker = 'persona'
      begin select raise(abort, 'Aussetzer'); end`);
    await senden(page, "Guten Tag.");
    // Nach dem ersten gescheiterten Versuch ist die Datenbank wieder da.
    for (let i = 0; !server.log().includes("Noch ein Versuch"); i++) {
      if (i > 200) throw new Error("Kein zweiter Versuch");
      await new Promise((r) => setTimeout(r, 25));
    }
    sql.run("drop trigger aussetzer");
    await page.locator(".bubble.persona").waitFor({ timeout: 8000 });
    await page.locator("#beitrag:enabled").waitFor();
    await page.reload({ waitUntil: "networkidle" });
    gleich(await page.locator(".bubble").count(), 2, "Beiträge nach dem Neuladen");
  } finally {
    sql.run("drop trigger if exists aussetzer");
    sql.close();
  }
});

await step("Fehlerseite von Cloudflare: ein Satz statt HTML im Gespräch", async () => {
  await page.route("**/turn", (route) =>
    route.fulfill({ status: 429, contentType: "text/html", body: "<!DOCTYPE html><h1>Error 1027</h1>" }),
  );
  try {
    await senden(page, "Was machen Sie beruflich?");
    await hinweis(page, "Tagesgrenze");
    if ((await page.innerText("main")).includes("DOCTYPE")) throw new Error("HTML im Gespräch");
    gleich(await page.inputValue("#beitrag"), "Was machen Sie beruflich?", "Text im Feld");
  } finally {
    await page.unroute("**/turn");
  }
});

await step("Server schweigt: Hinweis, dann von selbst neu laden, Text steht wieder da", async () => {
  const p = await kontext.newPage();
  try {
    await p.clock.install();
    await p.goto(page.url(), { waitUntil: "networkidle" });
    await p.route("**/turn", () => {});
    await senden(p, "Hören Sie mich?");
    await p.clock.runFor(13_000);
    await p.getByText("Das dauert länger als sonst").waitFor({ timeout: 3000 });
    const geladen = p.waitForEvent("load", { timeout: 8000 });
    await p.clock.runFor(63_000);
    await geladen;
    await p.waitForFunction(() => document.querySelector("#beitrag")?.value === "Hören Sie mich?");
    gleich(await p.locator(".bubble").count(), 2, "Beiträge");
  } finally {
    await p.close();
  }
});

await step("Zugang läuft mitten im Gespräch ab: Text überlebt, danach geht es hier weiter", async () => {
  const adresse = page.url();
  // Der Satz aus dem vorletzten Schritt steht noch im Feld, löschen geht hier nicht.
  const satz = "Was machen Sie beruflich?";
  gleich(await page.inputValue("#beitrag"), satz, "Text vorher");
  await kontext.clearCookies();
  await page.getByRole("button", { name: "Senden" }).click();
  await hinweis(page, "Der Zugang ist abgelaufen");
  await page.reload({ waitUntil: "networkidle" });
  gleich(new URL(page.url()).pathname, "/login", "Nach dem Neuladen");
  await anmelden(page, CODE);
  gleich(page.url(), adresse, "Seite nach der Anmeldung");
  await page.waitForFunction((s) => document.querySelector("#beitrag")?.value === s, satz);
});

await step("Tagesgrenze: Gespräch und Auswertung hören auf, bevor etwas kostet", async () => {
  const sql = datenbank();
  try {
    const [{ anzahl }] = sql.all("select anzahl from ki_anfragen");
    // Der abgelehnte und der abgebrochene Beitrag haben die KI nie erreicht.
    gleich(anzahl, 1, "Bisher gezählt");
    for (let i = anzahl; i < GRENZE; i++) {
      if (await page.getByText("Das Gespräch ist beendet.").count()) await gespraech(page);
      await senden(page, `Frage ${i}?`);
      await page.waitForFunction(
        () => !document.querySelector("#beitrag") || !document.querySelector("#beitrag").disabled,
      );
    }
    gleich(sql.all("select anzahl from ki_anfragen")[0].anzahl, GRENZE, "Gezählt");
    const vorher = sql.all("select count(*) n from session_turns")[0].n;

    // Ein Gespräch mit zwei Beiträgen, das sich auswerten ließe.
    const [{ id }] = sql.all(`select session_id id from session_turns where speaker = 'user'
      group by session_id having count(*) >= 2 limit 1`);
    await gespraech(page);
    await senden(page, "Noch einer.");
    await hinweis(page, "Für heute sind 6 Anfragen an die KI erreicht");
    gleich(await page.inputValue("#beitrag"), "Noch einer.", "Text im Feld");
    await page.goto(`${BASE}/train/${id}/feedback`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Gespräch auswerten" }).click();
    await hinweis(page, "Für heute sind 6 Anfragen an die KI erreicht");
    gleich(sql.all("select count(*) n from session_turns")[0].n, vorher, "Beiträge");
    gleich(sql.all("select count(*) n from evaluation_jobs")[0].n, 0, "Aufträge");

    await page.goto(`${BASE}/daten`, { waitUntil: "networkidle" });
    await page.getByText("Heute 6 von höchstens 6 Anfragen an die KI.").waitFor();

    // Am nächsten Tag geht es weiter.
    sql.run("update ki_anfragen set tag = '2020-01-01'");
    await page.goto(`${BASE}/train/${id}/feedback`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Gespräch auswerten" }).click();
    await page.getByText("Als Nächstes").or(page.locator(".quote")).first().waitFor({ timeout: 10000 });
  } finally {
    sql.close();
  }
});

await step("Auswertung ohne Verbindung: die Seite sagt es und fragt weiter", async () => {
  await gespraech(page);
  for (const text of ["Voll hier heute.", "Was machen Sie beruflich?"]) {
    await senden(page, text);
    await page.locator("#beitrag:enabled").waitFor();
  }
  await page.goto(`${page.url()}/feedback`, { waitUntil: "networkidle" });
  await page.route("**/evaluate", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 202, json: { status: "running" } })
      : route.abort(),
  );
  await page.getByRole("button", { name: "Gespräch auswerten" }).click();
  await page.getByText("Gerade keine Verbindung zur App").waitFor({ timeout: 12000 });
  await page.unroute("**/evaluate");
  // Der Auftrag kam nie an. Die Seite erfährt es, sobald sie wieder durchkommt.
  await page.getByText("Gerade keine Verbindung zur App").waitFor({ state: "detached", timeout: 8000 });
});

await step("Zu viele falsche Codes: gesperrt, angemeldete Geräte arbeiten weiter", async () => {
  const fremd = await browser.newPage();
  try {
    for (let i = 0; i < 10; i++) {
      await fremd.request.post(`${BASE}/api/login`, { form: { code: `geraten-${i}-xxxxxxxx` }, maxRedirects: 0 });
    }
    await fremd.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await anmelden(fremd, CODE);
    await fremd.getByText("Zu viele Versuche").waitFor();
  } finally {
    await fremd.close();
  }
  gleich((await page.goto(`${BASE}/daten`)).status(), 200, "Angemeldetes Gerät");
});

await step("Alle Seiten halten sich an die Inhaltsregeln des Browsers", async () => {
  for (const pfad of ["/", "/train", "/missions", "/reflect", "/event", "/daten", "/personas", "/offline.html"]) {
    const res = await page.goto(BASE + pfad, { waitUntil: "networkidle" });
    if (!res.headers()["content-security-policy"]?.includes("default-src 'self'")) throw new Error(`${pfad} ohne CSP`);
    gleich(res.headers()["x-powered-by"], undefined, "x-powered-by");
  }
  if (verstoesse.length) throw new Error([...new Set(verstoesse)].join("; "));
});

await browser.close();
await raeumeAuf();
console.log(results.join("\n"));
console.log(`\n${results.length - failures} von ${results.length} bestanden.`);
process.exit(failures > 0 ? 1 : 0);
