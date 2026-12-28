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
const GRENZE = 5;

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
const { bisZumEnde, starte, waehle, weiter } = await import("./training.mjs");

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
const frage = async (p, text) => {
  if (!(await p.locator("#frage").isVisible())) await p.getByText("Rückfrage an die KI").click();
  await p.fill("#frage", text);
  await p.getByRole("button", { name: "Frage stellen" }).click();
};
const ungespeichert = (p, text) =>
  p.getByRole("status").filter({ hasText: "Noch nicht gespeichert." }).filter({ hasText: text }).waitFor({ timeout: 8000 });
const gespeichert = (p) => p.getByText("Noch nicht gespeichert.").waitFor({ state: "detached" });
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
  await starte(page, BASE);
  const sql = datenbank();
  const tabellen = ["session_turns", "rueckfragen", "reflections", "events"];
  try {
    for (const t of tabellen) {
      sql.run(`create trigger stoerung_${t} before insert on ${t} begin select raise(abort, 'Stoerung'); end`);
    }
    await frage(page, `${PRIVAT} in der Frage`);
    await hinweis(page, "Die Datenbank hat nicht mitgespielt");
    gleich(await page.inputValue("#frage"), `${PRIVAT} in der Frage`, "Text im Feld");
    await waehle(page, "strong");
    await ungespeichert(page, "Die Datenbank hat nicht mitgespielt");
    if (/Failed query|insert into/.test(await page.content())) throw new Error("Interna im Browser");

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
  // Die Störung ist vorbei: Die Wahl ist noch da und lässt sich speichern.
  await page.getByRole("button", { name: "Jetzt speichern" }).click();
  await gespeichert(page);
  await page.reload({ waitUntil: "networkidle" });
  gleich(await page.locator(".bubble.user").count(), 1, "Eigene Antworten");
  const log = server.log();
  if (!log.includes("Stoerung")) throw new Error("Der Fehler steht gar nicht im Log");
  if (log.includes(PRIVAT)) throw new Error("Privater Wortlaut im Serverlog");
});

await step("Kurzer Aussetzer beim Speichern: die Antwort der KI geht nicht verloren", async () => {
  const sql = datenbank();
  try {
    sql.run("create trigger aussetzer before insert on rueckfragen begin select raise(abort, 'Aussetzer'); end");
    const vorher = server.log().split("Noch ein Versuch").length;
    await frage(page, "Klingt das zu forsch?");
    // Nach dem ersten gescheiterten Versuch ist die Datenbank wieder da.
    for (let i = 0; server.log().split("Noch ein Versuch").length === vorher; i++) {
      if (i > 200) throw new Error("Kein zweiter Versuch");
      await new Promise((r) => setTimeout(r, 25));
    }
    sql.run("drop trigger aussetzer");
    await page.locator(".ki-antwort").waitFor({ timeout: 8000 });
    gleich(sql.all("select count(*) n from rueckfragen")[0].n, 1, "Gespeicherte Rückfragen");
  } finally {
    sql.run("drop trigger if exists aussetzer");
    sql.close();
  }
});

await step("Fehlerseite von Cloudflare: ein Satz statt HTML, das Gespräch läuft weiter", async () => {
  await starte(page, BASE);
  await page.route("**/weg", (route) =>
    route.fulfill({ status: 429, contentType: "text/html", body: "<!DOCTYPE html><h1>Error 1027</h1>" }),
  );
  await waehle(page, "strong");
  await ungespeichert(page, "Tagesgrenze");
  if ((await page.innerText("main")).includes("DOCTYPE")) throw new Error("HTML im Gespräch");
  await weiter(page);
  await waehle(page, "strong");
  await page.unroute("**/weg");
  await page.getByRole("button", { name: "Jetzt speichern" }).click();
  await gespeichert(page);
  await page.reload({ waitUntil: "networkidle" });
  gleich(await page.locator(".bubble.user").count(), 2, "Eigene Antworten");
});

await step("Server schweigt: die Seite sagt es und holt das Speichern nach", async () => {
  const p = await kontext.newPage();
  try {
    // Dieselbe Wartezeit wie in der App, nur kürzer.
    await p.addInitScript(() => {
      const echt = AbortSignal.timeout.bind(AbortSignal);
      AbortSignal.timeout = (ms) => echt(ms / 20);
    });
    await starte(p, BASE);
    await p.route("**/weg", () => {});
    await waehle(p, "strong");
    await ungespeichert(p, "Keine Verbindung");
    await p.unroute("**/weg");
    await p.evaluate(() => dispatchEvent(new Event("online")));
    await gespeichert(p);
  } finally {
    await p.close();
  }
});

await step("Zugang läuft mitten im Gespräch ab: die Wahl überlebt, danach geht es hier weiter", async () => {
  const adresse = page.url();
  await kontext.clearCookies();
  await waehle(page, "strong");
  await ungespeichert(page, "Der Zugang ist abgelaufen");
  await page.reload({ waitUntil: "networkidle" });
  gleich(new URL(page.url()).pathname, "/login", "Nach dem Neuladen");
  await anmelden(page, CODE);
  gleich(page.url(), adresse, "Seite nach der Anmeldung");
  gleich(await page.locator(".bubble.user").count(), 3, "Eigene Antworten");
  await page.waitForTimeout(500);
  const { turns } = await (await page.request.get(`${BASE}/api/export`)).json();
  const id = new URL(adresse).pathname.split("/")[2];
  gleich(turns.filter((t) => t.sessionId === id && t.speaker === "user").length, 3, "Gespeichert");
});

await step("Tagesgrenze: Rückfragen hören auf, bevor etwas kostet, das Training läuft weiter", async () => {
  const sql = datenbank();
  const anzahl = () => sql.all("select anzahl from ki_anfragen")[0].anzahl;
  try {
    // Bisher eine abgelehnte und eine gespeicherte Rückfrage. Das Training zählt nicht.
    gleich(anzahl(), 2, "Bisher gezählt");
    await starte(page, BASE);
    // Gleichzeitig gestellt, damit sich keine an der Grenze vorbeischiebt.
    const id = new URL(page.url()).pathname.split("/")[2];
    const antworten = await Promise.all(
      Array.from({ length: 6 }, () =>
        page.request.post(`${BASE}/api/sessions/${id}/rueckfrage`, {
          data: { weg: [], gewaehlt: false, frage: "Was könnte ich hier sagen?" },
        }),
      ),
    );
    gleich(antworten.filter((r) => r.status() === 200).length, GRENZE - 2, "Beantwortet");
    gleich(antworten.filter((r) => r.status() === 429).length, 6 - (GRENZE - 2), "Abgelehnt");
    gleich(anzahl(), GRENZE, "Gezählt");

    await frage(page, "Noch eine?");
    await hinweis(page, `Für heute sind ${GRENZE}`);
    gleich(await page.inputValue("#frage"), "Noch eine?", "Text im Feld");
    await bisZumEnde(page);
    await page.getByRole("link", { name: "Feedback ansehen" }).waitFor();

    await page.goto(`${BASE}/daten`, { waitUntil: "networkidle" });
    await page.getByText(`Heute ${GRENZE} von höchstens ${GRENZE} Rückfragen an die KI.`).waitFor();

    // Alles löschen setzt die Grenze nicht zurück, sonst wäre sie keine (Regel 10).
    // Ältere Zähler gehen dabei mit.
    sql.run("insert into ki_anfragen (tag, anzahl) values ('2020-01-02', 3)");
    await page.fill("#confirm", "LOESCHEN");
    await page.click('button:has-text("Alle eigenen Daten löschen")');
    await page.getByText("Alle eigenen Daten sind gelöscht.").waitFor({ timeout: 8000 });
    gleich(JSON.stringify(sql.all("select anzahl from ki_anfragen")), JSON.stringify([{ anzahl: GRENZE }]), "Zähler nach dem Löschen");
    await starte(page, BASE);
    await frage(page, "Geht es nach dem Löschen weiter?");
    await hinweis(page, `Für heute sind ${GRENZE}`);

    // Am nächsten Tag geht es weiter.
    sql.run("update ki_anfragen set tag = '2020-01-01'");
    await starte(page, BASE);
    await frage(page, "Und heute?");
    await page.locator(".ki-antwort").waitFor();
  } finally {
    sql.close();
  }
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
