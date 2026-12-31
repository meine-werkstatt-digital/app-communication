/**
 * Durchlauf durch die Kernwege im echten Browser.
 *
 *   npm run build && npm start      (in .dev.vars kein API-Key)
 *   npm run e2e
 *
 * Prüft die Wege ohne API-Key: Missionen, Kalibrierung, Reflexion,
 * Szenarienauswahl und das Training. Ohne Key fehlen nur die Rückfragen (E90).
 */
import { chromium } from "playwright";
import { datenbank } from "./datenbank.mjs";
import { pruefeAufHandy } from "./mobil.mjs";
import { bisZumEnde, sessionId, starte, waehle, zumFeedback } from "./training.mjs";

/** Kalendertag in deutscher Zeit wie in der App (E51). In UTC wäre es nachts der Vortag. */
const inTagen = (n) =>
  new Date(Date.now() + n * 86400000).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const EXECUTABLE = process.env.PLAYWRIGHT_CHROMIUM ?? undefined;
/** Ordner für Handy-Bildschirmfotos, nur zum Ansehen. */
const BILDER = process.env.E2E_SCREENSHOTS;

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

/** Läuft im Browser. Texte unter 4,5 zu 1, der Schwelle aus WCAG 2 für normalen Text. */
function kontrast() {
  const farbe = (c) => c.match(/[\d.]+/g).map(Number);
  const hell = (c) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const schwach = [];
  for (const el of document.querySelectorAll("body *")) {
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!el.offsetParent || el.disabled || (!text && !el.placeholder)) continue;
    let grund = el;
    while (grund && farbe(getComputedStyle(grund).backgroundColor)[3] === 0) grund = grund.parentElement;
    const b = hell(farbe(getComputedStyle(grund ?? document.body).backgroundColor).slice(0, 3));
    const a = hell(farbe(getComputedStyle(el, el.placeholder ? "::placeholder" : null).color).slice(0, 3));
    const wert = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (wert < 4.5) schwach.push(`${wert.toFixed(2)} ${(el.placeholder || el.textContent).slice(0, 40)}`);
  }
  return { schwach, schema: getComputedStyle(document.documentElement).colorScheme };
}

const browser = await chromium.launch(EXECUTABLE ? { executablePath: EXECUTABLE } : {});
const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
const browserfehler = [];
page.on("pageerror", (e) => browserfehler.push(`${page.url()} ${e.message.slice(0, 120)}`));

await step("Als App auf dem Handy installierbar", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  const head = await page.evaluate(() => ({
    manifest: document.querySelector('link[rel="manifest"]')?.getAttribute("href") ?? null,
    theme: document.querySelectorAll('meta[name="theme-color"]').length,
    apple: document.querySelector('link[rel="apple-touch-icon"]') !== null,
    capable:
      document.querySelector('meta[name="mobile-web-app-capable"]') !== null ||
      document.querySelector('meta[name="apple-mobile-web-app-capable"]') !== null,
  }));
  if (!head.manifest) throw new Error("Kein Manifest verlinkt");
  if (head.theme < 1) throw new Error("Keine theme-color");
  if (!head.apple) throw new Error("Kein Apple-Touch-Icon");
  if (!head.capable) throw new Error("Kein Vollbild-Meta");

  const manifest = await (await page.request.get(BASE + head.manifest)).json();
  if (manifest.display !== "standalone") throw new Error("Manifest oeffnet nicht im Vollbild");
  if (manifest.icons.length < 3) throw new Error("Zu wenige Icons");
  if (!manifest.icons.some((i) => i.purpose === "maskable")) {
    throw new Error("Kein maskierbares Icon, Android schneidet sonst zu");
  }
  for (const icon of manifest.icons) {
    const res = await page.request.get(BASE + icon.src);
    if (!res.ok()) throw new Error(`Icon fehlt: ${icon.src}`);
  }
  if (!(await page.request.get(`${BASE}/sw.js`)).ok()) throw new Error("Kein Service Worker");
  if (!(await page.request.get(`${BASE}/offline.html`)).ok()) throw new Error("Keine Offline-Seite");
});

await step("Layout passt auf ein Handy", async () => {
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const small = await mobile.newPage();
  try {
    for (const path of ["/", "/train", "/missions", "/event"]) {
      await small.goto(BASE + path, { waitUntil: "networkidle" });
      const check = await small.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        tinyInputs: [...document.querySelectorAll("input,textarea,select")].filter(
          (el) => parseFloat(getComputedStyle(el).fontSize) < 16,
        ).length,
      }));
      if (check.overflow) throw new Error(`${path}: horizontaler Ueberlauf`);
      // Unter 16px zoomt iOS beim Antippen ins Feld hinein.
      if (check.tinyInputs) throw new Error(`${path}: ${check.tinyInputs} zu kleine Eingabefelder`);
    }
  } finally {
    await mobile.close();
  }
});

await step("Chrome meldet kein Hindernis für die Installation", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await page.context().newCDPSession(page);
  const { errors } = await cdp.send("Page.getAppManifest");
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  await cdp.detach();
  const alle = [...errors.map((e) => e.message), ...installabilityErrors.map((e) => e.errorId)];
  if (alle.length) throw new Error(alle.join(", "));
});

// Diese drei Schritte brauchen eine leere Datenbank und stehen deshalb vorn.
await step("Leere Datenbank: Einstieg statt leerer Tabellen", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  const radar = await page.locator('section[aria-labelledby="radar-titel"]').innerText();
  for (const erwartet of ["Dein Einstieg", "Deine erste Übung", "Heute üben"]) {
    if (!radar.includes(erwartet)) throw new Error(`Fehlt: ${erwartet}`);
  }
  if (radar.includes("Zuletzt gewachsen")) throw new Error("Wachstum ohne ein einziges Gespräch");
});

await step("Leere Startseite passt auf 390 und 360 px", async () => {
  await pruefeAufHandy(browser, `${BASE}/`, { bilder: BILDER, name: "start-leer" });
});

await step("Heute üben startet mit einem Klick ein Gespräch", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Heute üben" }).click();
  await page.waitForURL("**/train/ses_*", { timeout: 15000 });
});

await step("Abgebrochene Übung: die Startseite führt zurück ins selbe Gespräch", async () => {
  const id = sessionId(page);
  // Erst wenn gespeichert ist, kennt die Startseite die Antwort.
  await Promise.all([page.waitForResponse((r) => r.url().endsWith("/weg") && r.ok()), waehle(page, "strong")]);
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Gespräch fortsetzen" }).click();
  await page.waitForURL(`**/train/${id}`);
  await page.locator(".bubble.user").waitFor();
});

await step("Ohne Netz starten: die Seite bleibt stehen und sagt warum", async () => {
  const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const handy = await context.newPage();
  try {
    for (const [pfad, knopf] of [["/", "Heute üben"], ["/train", "Dieses Training starten"]]) {
      await handy.goto(BASE + pfad, { waitUntil: "networkidle" });
      const start = handy.locator("button", { hasText: knopf }).first();
      await context.setOffline(true);
      await start.click();
      await handy.getByRole("alert").filter({ hasText: "Keine Verbindung" }).waitFor({ timeout: 3000 });
      if (new URL(handy.url()).pathname !== pfad) throw new Error(`${pfad}: Seite verlassen`);
      await context.setOffline(false);
      await start.click();
      await handy.waitForURL("**/train/ses_*", { timeout: 15000 });
    }
  } finally {
    await context.close();
  }
});

await step("Dashboard lädt", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  if (!(await page.getByText("15 Minuten Training").isVisible())) throw new Error("Karte fehlt");
});

await step("Tagesplan zeigt vier Schritte mit Zustand", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  for (const title of ["Aufwärmen und Ergebnisse nachtragen", "Gespräch", "Feedback und ein neuer Versuch", "Mission für die echte Welt"]) {
    if (!text.includes(title)) throw new Error(`Schritt fehlt: ${title}`);
  }
  if (!text.includes("Weiter:")) throw new Error("Kein Hinweis auf den nächsten Schritt");
});

await step("Aufwärmübung des Tages steht mit Begründung da", async () => {
  const text = await page.textContent("main");
  if (!text.includes("Aufwärmen:")) throw new Error("Keine Aufwärmübung");
  if (!text.includes("laut gesprochen, nicht getippt")) {
    throw new Error("Hinweis zur Ausführung fehlt");
  }
});

await step("Mission ohne Wenn-Dann wird abgelehnt", async () => {
  await page.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
  await page.click('button:has-text("Mission speichern")');
  await page.waitForTimeout(400);
  if (await page.$eval("#trigger", (el) => el.checkValidity())) {
    throw new Error("Pflichtfeld wurde nicht erzwungen");
  }
});

await step("Mission mit Vorhersage anlegen", async () => {
  await page.selectOption("#template", { index: 2 });
  await page.fill("#trigger", "morgen die Messehalle betrete");
  await page.fill("#location", "Messe Leipzig, Garderobe");
  await page.fill("#action", "frage ich die erste Person, ob sie zum ersten Mal hier ist");
  await page.fill("#rej", "60");
  await page.fill("#dis", "8");
  await page.fill("#fear", "Sie antwortet einsilbig und dreht sich weg");
  await page.click('button:has-text("Mission speichern")');
  await page.waitForTimeout(1200);
  await page.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
  if (!(await page.getByText("Messe Leipzig, Garderobe").first().isVisible())) {
    throw new Error("Mission wurde nicht gespeichert");
  }
});

await step("Mission steht als ganzer Satz da", async () => {
  for (const pfad of ["/missions", "/"]) {
    await page.goto(`${BASE}${pfad}`, { waitUntil: "networkidle" });
    await page.getByText("Wenn ich morgen die Messehalle betrete").first().waitFor();
  }
  await page.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
});

await step("Mission auflösen schreibt die Realität", async () => {
  await page.fill('input[name="actualOutcome"]', "Sie hat gelacht, wir haben 10 Minuten geredet");
  await page.fill('input[name="actualDiscomfort"]', "3");
  // Die Befürchtung steht dabei, und ohne Antwort geht es nicht weiter.
  const frage = page.getByLabel(/Deine Befürchtung war: „Sie antwortet einsilbig/);
  if (await frage.evaluate((el) => el.checkValidity())) throw new Error("Antwort ist vorausgefüllt");
  await frage.selectOption("nein");
  await page.click('button:has-text("Ergebnis speichern")');
  await page.waitForTimeout(1200);
  await page.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
  if (!(await page.getByText("Erwartet: 8 / Erlebt: 3").first().isVisible())) {
    throw new Error("Kalibrierung nicht sichtbar");
  }
  // Angelegt und am selben Tag erledigt: der Schritt bleibt abgehakt.
  await page.goto(BASE, { waitUntil: "networkidle" });
  if (!(await page.innerText("main")).includes("1 heute angelegt")) {
    throw new Error("Der Tagesplan vergisst die erledigte Mission");
  }
});

await step("Nicht gemachte Mission zählt nicht als ausgebliebene Befürchtung", async () => {
  await page.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
  await page.fill("#trigger", "ich den Raum betrete");
  await page.fill("#location", "Testhalle");
  await page.fill("#action", "spreche ich eine Person an");
  await page.click('button:has-text("Mission speichern")');
  await page.getByText("Offen (1)").waitFor();
  if (await page.locator('select[name="fearMaterialized"]').count()) {
    throw new Error("Frage nach einer Befürchtung, die niemand genannt hat");
  }
  await page.selectOption('select[name="status"]', "skipped");
  await page.click('button:has-text("Ergebnis speichern")');
  await page.getByText("Abgeschlossen (2)").waitFor();
  // Nur die Karte unter "Abgeschlossen": genau dieser Absatz, ohne Formular.
  const card = page.locator("div.card").filter({
    has: page.getByText("spreche ich eine Person an", { exact: true }),
  });
  if ((await card.textContent()).includes("Befürchtung")) {
    throw new Error("Übersprungene Mission zeigt ein Ergebnis");
  }
});

await step("Doppelklick speichert eine Mission nur einmal", async () => {
  await page.fill("#trigger", "ich an der Kasse stehe");
  await page.fill("#location", "Kantine");
  await page.fill("#action", "grüße ich zuerst");
  await page.dblclick('button:has-text("Mission speichern")');
  await page.getByText("Gespeichert. Die Mission steht unten").waitFor();
  await page.waitForTimeout(500);
  await page.reload({ waitUntil: "networkidle" });
  if (!(await page.getByText("Offen (1)").isVisible())) throw new Error("Mehr als eine Mission");
  await page.selectOption('select[name="status"]', "skipped");
  await page.click('button:has-text("Ergebnis speichern")');
  await page.getByText("Abgeschlossen (3)").waitFor();
});

await step("Ohne Netz bleibt ein ausgefülltes Formular stehen", async () => {
  const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const handy = await context.newPage();
  try {
    await handy.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
    await handy.fill("#situation", "Funkloch in Halle 3");
    await handy.fill("#personRole", "Inhaber Bau");
    await handy.fill("#whatWorked", "Zugehört statt gepitcht");
    await context.setOffline(true);
    await handy.click('button:has-text("Speichern")');
    await handy.getByText("Nicht gespeichert. Deine Eingaben stehen noch hier.").waitFor();
    if ((await handy.inputValue("#whatWorked")) !== "Zugehört statt gepitcht") throw new Error("Text ist weg");
    await context.setOffline(false);
    await handy.click('button:has-text("Speichern")');
    await handy.getByText("Gespeichert. Der Eintrag steht unten").waitFor();
    if (await handy.inputValue("#whatWorked")) throw new Error("Formular nicht geleert");

    // Eine einzelne Notiz lässt sich mit Rückfrage wieder löschen.
    const notiz = handy.getByRole("button", { name: "Notiz löschen: Funkloch in Halle 3" });
    handy.once("dialog", (d) => d.dismiss());
    await notiz.click();
    await handy.waitForTimeout(300);
    if (!(await notiz.count())) throw new Error("Trotz Abbruch gelöscht");
    handy.once("dialog", (d) => d.accept());
    await notiz.click();
    await notiz.waitFor({ state: "detached" });
  } finally {
    await context.close();
  }
});

await step("Eine Mission lässt sich mit Rückfrage löschen, samt Vorhersage", async () => {
  const p = await browser.newPage({ viewport: { width: 360, height: 800 } });
  try {
    await p.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
    await p.selectOption("#template", "mi_l8_naechster_schritt");
    // Gefragt wird nach dem Scheitern, sonst zählt eine Zusage als Ablehnung (E72).
    await p.getByText("Wie wahrscheinlich sagt die Person ab, in Prozent?").waitFor();
    await p.fill("#trigger", "morgen ein Gespräch beende");
    await p.fill("#location", "Messe");
    await p.fill("#action", "nenne ich einen Tippfehler");
    await p.fill("#rej", "90");
    await p.click('button:has-text("Mission speichern")');
    await p.getByText("Gespeichert.").waitFor();
    const karte = p.locator(".card", { hasText: "nenne ich einen Tippfehler" });
    await karte.getByText(/^Angelegt am \d+\.\d+\.\d{4}$/).waitFor();
    const knopf = p.getByRole("button", { name: "Mission löschen: nenne ich einen Tippfehler" });
    p.once("dialog", (d) => d.dismiss());
    await knopf.click();
    await p.waitForTimeout(300);
    if (!(await knopf.count())) throw new Error("Trotz Abbruch gelöscht");
    p.once("dialog", (d) => d.accept());
    await knopf.click();
    await knopf.waitFor({ state: "detached" });
    const daten = await (await p.request.get(`${BASE}/api/export`)).text();
    if (daten.includes("nenne ich einen Tippfehler")) throw new Error("Steht noch im Export");
  } finally {
    await p.close();
  }
});

await step("Kalibrierung nennt Unsicherheit statt Trend", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("reicht noch nicht für eine Aussage")) throw new Error("Keine Unsicherheitsangabe");
});

await step("Reflexion speichert Rolle statt Name", async () => {
  await page.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
  await page.fill("#situation", "Messe Leipzig, Kaffeestand");
  await page.fill("#personRole", "GF Tischlerei, ca. 10 Mitarbeiter");
  await page.fill("#whatWasHard", "Übergang auf Business kam nicht");
  await page.fill("#est", "7");
  await page.click('button:has-text("Speichern")');
  await page.waitForTimeout(1200);
  await page.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
  if (!(await page.getByText("GF Tischlerei, ca. 10 Mitarbeiter").first().isVisible())) {
    throw new Error("Reflexion wurde nicht gespeichert");
  }
});

await step("Vorschlag erscheint mit Begründung", async () => {
  await page.goto(`${BASE}/train`, { waitUntil: "networkidle" });
  if (!(await page.getByRole("heading", { name: "Vorschlag" }).isVisible())) {
    throw new Error("Kein Vorschlag");
  }
  if (!(await page.getByText("Dieses Training starten").isVisible())) {
    throw new Error("Kein Startknopf am Vorschlag");
  }
});

await step("Vorschlag folgt einer offenen Mission", async () => {
  // Die erste Mission wurde oben aufgeloest und ist damit nicht mehr offen.
  // Für diesen Test braucht es eine, die offen bleibt.
  await page.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
  await page.selectOption("#template", { label: "Stufe 4: Bei einem Thema bleiben" });
  await page.fill("#trigger", "beim nächsten Gespräch merke, dass ich abschweife");
  await page.fill("#location", "egal wo");
  await page.fill("#action", "bleibe ich drei Fragen lang beim selben Thema");
  await page.fill("#dis", "4");
  await page.click('button:has-text("Mission speichern")');
  await page.getByText("Gespeichert. Die Mission steht unten").waitFor();
  // Das Formular ist leer, dann darf auch die Vorlage nicht mehr anhängen.
  if (await page.locator('input[name="skillIds"]').count()) {
    throw new Error("Fähigkeiten der alten Vorlage hängen an der nächsten Mission");
  }

  await page.goto(`${BASE}/train`, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("offene Mission")) {
    throw new Error("Begründung nennt die offene Mission nicht");
  }
});

await step("Fähigkeiten melden fehlende Datenbasis", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("Noch keine ausgewerteten Gespräche")) {
    throw new Error("Keine Aussage zur Datenlage der Fähigkeiten");
  }
});

await step("Veranstaltung anlegen erzeugt eine Vorbereitung", async () => {
  await page.goto(`${BASE}/event`, { waitUntil: "networkidle" });
  await page.fill("#title", "Ostdeutscher Unternehmertag");
  await page.fill("#eventDate", inTagen(5));
  await page.selectOption("#type", "unternehmertag");
  await page.fill("#goal", "Drei Betriebe kennenlernen, ein Folgetermin");
  // Auf dem Handy: Der Plan ersetzt das Formular. Sein Anfang ist die Bestätigung.
  await page.setViewportSize({ width: 360, height: 640 });
  await page.getByRole("button", { name: "Vorbereitung erzeugen" }).click();
  const titel = page.getByRole("heading", { name: "Ostdeutscher Unternehmertag" });
  await titel.waitFor();
  await page.waitForTimeout(500);
  const oben = await titel.evaluate((h) => h.getBoundingClientRect().top);
  await page.setViewportSize({ width: 900, height: 1200 });
  if (oben < 0 || oben > 640) throw new Error(`Titel nicht im Bild, oberer Rand bei ${Math.round(oben)}`);
  await page.goto(`${BASE}/event`, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("Ostdeutscher Unternehmertag")) throw new Error("Veranstaltung fehlt");
  if (!text.includes("Trainings davor")) throw new Error("Kein Trainingsplan");
  if (!text.includes("In 5 Tagen")) throw new Error(`Zeitangabe fehlt`);
});

await step("Vorbereitung nennt Prinzip-Referenzen", async () => {
  const text = await page.textContent("main");
  if (!/\(P\d+\)/.test(text)) throw new Error("Erinnerungen ohne Prinzip-Referenz");
});

await step("Dashboard zeigt die anstehende Veranstaltung", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("Steht an")) throw new Error("Kein Hinweis auf dem Dashboard");
  if (!text.includes("Ostdeutscher Unternehmertag")) throw new Error("Titel fehlt");
});

await step("Teilnehmerkreis steuert die Vorbereitung sichtbar", async () => {
  await page.goto(`${BASE}/event`, { waitUntil: "networkidle" });
  const form = page.locator("form").last();
  await form.locator('input[name="title"]').fill("Innungsabend");
  await form.locator('input[name="eventDate"]').fill(inTagen(1));
  await form.locator('textarea[name="audience"]').fill("Inhaber aus dem Handwerk");
  await form.locator('button[type="submit"]').click();
  await page.getByText("Daraus berücksichtigt: Entscheider, Handwerksbetriebe.").waitFor();
});

await step("Weitere Veranstaltungen bleiben sichtbar, vergangene werden abgelehnt", async () => {
  await page.getByRole("heading", { name: "Danach" }).waitFor();
  if (!(await page.getByRole("heading", { name: "Ostdeutscher Unternehmertag" }).isVisible())) {
    throw new Error("Die spätere Veranstaltung ist verschwunden");
  }
  await page.fill("#eventDate", "2020-01-01");
  if (await page.$eval("#eventDate", (el) => el.checkValidity())) {
    throw new Error("Vergangenes Datum wird angenommen");
  }
  await page.fill("#eventDate", "12027-03-15");
  if (await page.$eval("#eventDate", (el) => el.checkValidity())) {
    throw new Error("Fünfstelliges Jahr wird angenommen");
  }
});

await step("Mission aus der Vorbereitung übernimmt Vorlage und Ort", async () => {
  await page.getByRole("link", { name: /Diese Mission anlegen/ }).first().click();
  await page.waitForURL("**/missions?*");
  if (!(await page.inputValue("#template"))) throw new Error("Vorlage fehlt");
  if ((await page.inputValue("#location")) !== "Innungsabend") throw new Error("Ort fehlt");
});

await step("Ein Name im Rollenfeld wird abgelehnt", async () => {
  await page.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
  const gueltig = () => page.$eval("#personRole", (el) => el.checkValidity());
  await page.fill("#personRole", "Herr Muster, Dachdecker");
  if (await gueltig()) throw new Error("Name wurde angenommen");
  await page.fill("#personRole", "Inhaber Dachdeckerei");
  if (!(await gueltig())) throw new Error("Rolle wurde abgelehnt");
  await page.fill("#situation", "Kaffee mit Herrn Muster");
  if (await page.$eval("#situation", (el) => el.checkValidity())) throw new Error("Name in der Situation");
  await page.fill("#situation", "Kaffee mit Sabine");
  const meldung = await page.$eval("#situation", (el) => el.validationMessage);
  if (!meldung.includes("„Sabine“")) throw new Error("Vorname ohne Anrede angenommen");
  await page.fill("#situation", "Müller hat zugesagt");
  if (await page.$eval("#situation", (el) => el.checkValidity())) throw new Error("Nachname angenommen");
  await page.fill("#situation", "   ");
  if (await page.$eval("#situation", (el) => el.checkValidity())) throw new Error("Nur Leerzeichen angenommen");
});

await step("Alle Seiten passen auf 390 und 360 px", async () => {
  await Promise.all(
    ["train", "event", "missions", "reflect", "daten", "personas", "gibtesnicht", "offline.html"].map(
      (pfad) => pruefeAufHandy(browser, `${BASE}/${pfad}`, { bilder: BILDER, name: pfad }),
    ),
  );
});

await step("Unbekannte Adresse: deutsche Seite mit Weg zurück", async () => {
  await page.goto(`${BASE}/train/ses_gibtesnicht`, { waitUntil: "networkidle" });
  if (!(await page.getByText("Das gibt es hier nicht").isVisible())) throw new Error("Meldung fehlt");
  if (!(await page.getByRole("link", { name: "Zur Startseite" }).isVisible())) throw new Error("Kein Ausweg");
});

await step("Persona-Prüfung bleibt im Browser erhalten", async () => {
  await page.goto(`${BASE}/personas`, { waitUntil: "networkidle" });
  const radios = page.getByRole("radio", { name: "anders" });
  if ((await radios.count()) !== 8) throw new Error(`Figuren: ${await radios.count()}`);
  await radios.first().check();
  await page.reload({ waitUntil: "networkidle" });
  const text = await page.getByLabel("Ergebnis als Text").inputValue();
  if (!text.includes("anders") || !text.includes("offen")) throw new Error("Stand verloren");
});

await step("Nicht gewinnbare Szenarien sind sichtbar", async () => {
  await page.goto(`${BASE}/train`, { waitUntil: "networkidle" });
  const count = await page.locator("text=nicht gewinnbar").count();
  if (count < 2) throw new Error(`nur ${count} nicht gewinnbare Szenarien`);
});

await step("Welten sind getrennt wählbar", async () => {
  await page.goto(`${BASE}/train?welt=dating_social`, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("Party, Küche")) throw new Error("Dating-Szenarien fehlen");
  if (text.includes("BNI")) throw new Error("Business-Szenarien in der Dating-Welt");

  await page.goto(`${BASE}/train?welt=networking_business`, { waitUntil: "networkidle" });
  const business = await page.textContent("main");
  if (!business.includes("Kaffeeschlange")) throw new Error("Business-Szenarien fehlen");
  if (business.includes("Party, Küche")) throw new Error("Dating-Szenarien in der Business-Welt");
});

await step("Unbekannte Welt fällt auf die Standardwelt zurück", async () => {
  await page.goto(`${BASE}/train?welt=erfunden`, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("Kaffeeschlange")) throw new Error("Kein Rückfall auf die Standardwelt");
});

await step("Dating-Welt trainiert Fragen statt Deuten", async () => {
  await page.goto(`${BASE}/train?welt=dating_social`, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("statt zu raten") && !text.includes("statt zu deuten")) {
    throw new Error("Das Szenario zum Auflösen von Unklarheit fehlt");
  }
});

await step("Veranstaltungsvorbereitung schlägt keine Dating-Szenarien vor", async () => {
  await page.goto(`${BASE}/event`, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (text.includes("Party") || text.includes("Theke")) {
    throw new Error("Dating-Szenario in der Veranstaltungsvorbereitung");
  }
});

await step("Datenseite zeigt Bestand und Aufbewahrung", async () => {
  await page.goto(`${BASE}/daten`, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!/Reflexion(en)? über reale Gespräche/.test(text)) throw new Error("Kein Bestand");
  if (!text.includes("Aufbewahrung")) throw new Error("Kein Aufbewahrungsabschnitt");
});

await step("Export liefert JSON mit den eigenen Daten", async () => {
  const res = await page.request.get(`${BASE}/api/export`);
  if (!res.ok()) throw new Error(`Status ${res.status()}`);
  const disposition = res.headers()["content-disposition"] ?? "";
  if (!disposition.includes("attachment")) throw new Error("Kein Download-Header");
  const body = await res.json();
  for (const key of ["sessions", "turns", "rueckfragen", "missions", "reflections", "calibrations"]) {
    if (!(key in body)) throw new Error(`Feld ${key} fehlt im Export`);
  }
  if (!Array.isArray(body.reflections) || body.reflections.length === 0) {
    throw new Error("Reflexion fehlt im Export");
  }
});

await step("Löschen verlangt ein getipptes Bestätigungswort", async () => {
  await page.goto(`${BASE}/daten`, { waitUntil: "networkidle" });
  await page.click('button:has-text("Alle eigenen Daten löschen")');
  await page.waitForTimeout(400);
  if (await page.$eval("#confirm", (el) => el.checkValidity())) {
    throw new Error("Bestätigung wurde nicht erzwungen");
  }
  for (const [wort, erwartet] of [["weg", false], ["löschen", true], ["LOESCHEN", true]]) {
    await page.fill("#confirm", wort);
    if ((await page.$eval("#confirm", (el) => el.checkValidity())) !== erwartet) {
      throw new Error(`"${wort}" falsch behandelt`);
    }
  }
});

await step("Angefangener Text übersteht Wegtippen und Neuladen", async () => {
  await page.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
  await page.fill("#whatWorked", "Angefangene Notiz");
  await page.click('nav a:has-text("Daten")');
  await page.waitForURL("**/daten");
  await page.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
  if ((await page.inputValue("#whatWorked")) !== "Angefangene Notiz") throw new Error("Notiz weg");
  if (!(await page.getByText("Dein angefangener Text ist noch da.").isVisible())) {
    throw new Error("Kein Hinweis auf den Entwurf");
  }

  await page.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
  await page.selectOption("#template", { index: 2 });
  const vorlage = await page.inputValue("#template");
  await page.fill("#trigger", "ich den Entwurf prüfe");
  await page.reload({ waitUntil: "networkidle" });
  if ((await page.inputValue("#template")) !== vorlage) throw new Error("Vorlage weg");
  if (!(await page.getByText("Geschafft, wenn:").first().isVisible())) throw new Error("Vorlage nicht aktiv");
  await page.fill("#location", "Büro");
  await page.fill("#action", "grüße ich");
  await page.click('button:has-text("Mission speichern")');
  await page.getByText("Gespeichert.").waitFor();
  await page.reload({ waitUntil: "networkidle" });
  if (await page.inputValue("#trigger")) throw new Error("Entwurf nach dem Speichern noch da");
});

await step("Offline-Seite kommt von selbst zurück, sobald der Server antwortet", async () => {
  const context = await browser.newContext();
  const p = await context.newPage();
  try {
    await p.goto(BASE);
    await p.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    // Der Datenexport ist der schwierige Fall: ein Herunterladen ersetzt die Seite nicht.
    await p.goto(`${BASE}/api/export`);
    await p.getByText("Geht auch ohne Internet").waitFor();
    await context.setOffline(false);
    await p.waitForURL("**/daten", { timeout: 10000 });
    await p.getByText("Daten herunterladen").waitFor();
  } finally {
    await context.close();
  }
});

await step("Ohne Netz starten, bevor React bereit ist: eigene Offline-Seite, danach geht es weiter", async () => {
  const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const p = await context.newPage();
  try {
    await p.goto(`${BASE}/train`, { waitUntil: "networkidle" });
    await p.waitForFunction(() => navigator.serviceWorker.controller);
    // Die Seite steht da, ihre Skripte kommen aber nicht an.
    await p.addInitScript(() => {
      if (sessionStorage.getItem("react")) return;
      new MutationObserver((liste) => {
        for (const n of liste.flatMap((m) => [...m.addedNodes])) if (n.tagName === "SCRIPT" && n.src) n.type = "text/plain";
      }).observe(document, { childList: true, subtree: true });
    });
    await p.reload({ waitUntil: "load" });
    await context.setOffline(true);
    await p.getByRole("button", { name: "Dieses Training starten" }).first().click({ noWaitAfter: true });
    await p.getByRole("heading", { name: "Keine Verbindung" }).waitFor({ timeout: 5000 });
    if (new URL(p.url()).pathname !== "/train") throw new Error(`Falsche Adresse: ${p.url()}`);
    await p.evaluate(() => sessionStorage.setItem("react", "1"));
    await context.setOffline(false);
    // Von selbst zurück, ohne Nachfrage des Browsers zum erneuten Senden.
    const start = p.getByRole("button", { name: "Dieses Training starten" }).first();
    await start.waitFor({ timeout: 10000 });
    await p.waitForLoadState("networkidle");
    await start.click();
    await p.waitForURL("**/train/ses_*", { timeout: 15000 });
  } finally {
    await context.close();
  }
});

await step("Anmelden ohne Netz: danach steht wieder die Anmeldung da, mit demselben Ziel", async () => {
  const context = await browser.newContext();
  const p = await context.newPage();
  const seite = `${BASE}/login?weiter=%2Ftrain`;
  try {
    await p.goto(seite, { waitUntil: "networkidle" });
    await p.waitForFunction(() => navigator.serviceWorker.controller);
    await context.setOffline(true);
    await p.fill("#code", "irgendwas");
    await p.getByRole("button", { name: "Öffnen" }).click({ noWaitAfter: true });
    await p.getByRole("heading", { name: "Keine Verbindung" }).waitFor({ timeout: 5000 });
    await context.setOffline(false);
    await p.getByRole("heading", { name: "Keine Verbindung" }).waitFor({ state: "detached", timeout: 10000 });
    await p.waitForLoadState("networkidle");
    if (p.url() !== seite) throw new Error(`Gelandet auf ${p.url()}`);
  } finally {
    await context.close();
  }
});

await step("Offline-Seite: träges Laden bricht sie nicht ab, hängendes versucht sie neu", async () => {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const p = await context.newPage();
  try {
    // Alle Fristen der Seite zehnmal kürzer: Nachfrage alle 0,4 Sekunden, verloren nach 2.
    await p.addInitScript(() => {
      for (const name of ["setTimeout", "setInterval"]) {
        const echt = window[name].bind(window);
        window[name] = (fn, ms) => echt(fn, ms / 10);
      }
    });
    await p.goto(`${BASE}/offline.html`);
    const geladen = [];
    // Das erste Laden bekommt nie eine Antwort. Bis zum zweiten lässt sich die Seite von
    // hier aus nicht ansprechen, deshalb zählen die Zeitpunkte.
    const zweites = new Promise((fertig) => {
      void p.route("**/offline.html", async (route) => {
        geladen.push(Date.now());
        if (geladen.length === 1) return;
        await route.continue();
        fertig(true);
      });
    });
    const zuSpaet = new Promise((fertig) => setTimeout(fertig, 8000, false));
    if (!(await Promise.race([zweites, zuSpaet]))) throw new Error(`Nach dem Hängen kein neuer Versuch (${geladen.length})`);
    const abstand = geladen[1] - geladen[0];
    if (abstand < 1800) throw new Error(`Laden schon nach ${abstand} ms abgebrochen`);
  } finally {
    await context.close();
  }
});

await step("Ohne Key: Training läuft ganz durch, nur die Rückfrage erklärt, was fehlt", async () => {
  const id = await starte(page, BASE);
  await page.getByText("Rückfrage an die KI").click();
  await page.locator(".rueckfrage").getByText("Dafür fehlt noch der Zugang zur KI (GEMINI_API_KEY)").waitFor();
  if (await page.locator("#frage").count()) throw new Error("Fragefeld ohne Key");
  const res = await page.request.post(`${BASE}/api/sessions/${id}/rueckfrage`, {
    data: { weg: [], gewaehlt: false, frage: "Was könnte ich hier sagen?" },
  });
  if (res.status() !== 503 || !/GEMINI_API_KEY/.test(await res.text())) throw new Error(`Status ${res.status()}`);
  await bisZumEnde(page);
  await zumFeedback(page);
  if (!(await page.locator(".quote").count())) throw new Error("Kein Feedback");
});

await step("Ohne Netz: das Gespräch läuft weiter und wird später nachgetragen", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const handy = await context.newPage();
  try {
    const id = await starte(handy, BASE);
    await handy.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    const gewaehlt = await bisZumEnde(handy, "ok", "strong");
    await handy.getByText("Noch nicht gespeichert.").waitFor();
    if (await handy.getByRole("link", { name: "Feedback ansehen" }).count()) {
      throw new Error("Feedback angeboten, das es noch nicht gibt");
    }
    await context.setOffline(false);
    await handy.getByText("Noch nicht gespeichert.").waitFor({ state: "detached" });
    await zumFeedback(handy);
    const { turns } = await (await handy.request.get(`${BASE}/api/export`)).json();
    const eigene = turns.filter((t) => t.sessionId === id && t.speaker === "user").map((t) => t.content);
    if (eigene.join("|") !== gewaehlt.map((o) => o.text).join("|")) throw new Error(`Gespeichert: ${eigene}`);
  } finally {
    await context.close();
  }
});

await step("Offline-Seite zeigt eine Übung und wechselt sie", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const handy = await context.newPage();
  try {
    await handy.goto(BASE, { waitUntil: "networkidle" });
    await handy.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await handy.goto(`${BASE}/missions`);
    const uebung = () => handy.locator(".uebung:visible h3").innerText();
    const erste = await uebung();
    await handy.click("#andere");
    if ((await uebung()) === erste) throw new Error("Andere Übung wechselt nicht");
    // Ein Vorleseprogramm erfährt nur so, dass eine andere Übung dasteht.
    if (!(await handy.locator("[aria-live] .uebung:visible").count())) throw new Error("Wechsel wird nicht angesagt");
    await context.setOffline(false);
    await handy.getByRole("heading", { name: "Neue Mission" }).waitFor();
  } finally {
    await context.close();
  }
});

await step("Vorlesen nur mit einer Stimme auf dem Gerät", async () => {
  await starte(page, BASE);
  const mitStimmen = async (stimmen) => {
    const p = await browser.newPage();
    await p.addInitScript((liste) => {
      const synth = { speaking: false, pending: false, cancel() {}, speak() {}, getVoices: () => liste };
      Object.defineProperty(window, "speechSynthesis", { value: synth });
    }, stimmen);
    await p.goto(page.url(), { waitUntil: "networkidle" });
    const ergebnis = {
      schalter: await p.getByLabel("Die Figur vorlesen lassen").count(),
      text: await p.textContent("main"),
    };
    await p.close();
    return ergebnis;
  };
  const online = { lang: "de-DE", localService: false };
  const nurOnline = await mitStimmen([online]);
  if (nurOnline.schalter || !nurOnline.text.includes("Vorlesen geht hier nicht")) {
    throw new Error("Vorlesen angeboten, obwohl der Text übertragen würde");
  }
  const beides = await mitStimmen([online, { lang: "de_DE", localService: true }]);
  if (!beides.schalter || !beides.text.includes("nichts wird übertragen")) {
    throw new Error("Vorlesen fehlt trotz Stimme auf dem Gerät");
  }
});

await step("Im anderen Fenster schon gelöscht: der Eintrag verschwindet ohne Fehler", async () => {
  for (const [pfad, felder, speichern, loeschen] of [
    ["reflect", { "#situation": "Zwei Fenster", "#personRole": "Rolle" }, "Speichern", "Notiz löschen: Zwei Fenster"],
    [
      "missions",
      { "#trigger": "ankomme", "#location": "Halle", "#action": "Zwei Fenster" },
      "Mission speichern",
      "Mission löschen: Zwei Fenster",
    ],
  ]) {
    const fenster = [await browser.newPage(), await browser.newPage()];
    try {
      const [a, b] = fenster;
      for (const p of fenster) p.on("dialog", (d) => d.accept());
      await a.goto(`${BASE}/${pfad}`, { waitUntil: "networkidle" });
      for (const [feld, wert] of Object.entries(felder)) await a.fill(feld, wert);
      await a.getByRole("button", { name: speichern }).click();
      await a.getByRole("button", { name: loeschen }).waitFor();
      await b.goto(`${BASE}/${pfad}`, { waitUntil: "networkidle" });
      for (const p of fenster) {
        await p.getByRole("button", { name: loeschen }).click();
        await p.getByRole("button", { name: loeschen }).waitFor({ state: "detached", timeout: 5000 });
      }
    } finally {
      for (const p of fenster) await p.close();
    }
  }
});

await step("Beim Speichern weitergetippt: der neue Text bleibt", async () => {
  const p = await browser.newPage();
  try {
    await p.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
    await p.route("**/reflect", async (route) => {
      if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, 1000));
      await route.continue();
    });
    await p.fill("#situation", "Weitergetippt");
    await p.fill("#personRole", "Rolle");
    await p.getByRole("button", { name: "Speichern" }).click();
    await p.fill("#whatWorked", "Kam während des Speicherns dazu");
    await p.getByText("Gespeichert.").waitFor();
    if ((await p.inputValue("#whatWorked")) !== "Kam während des Speicherns dazu") {
      throw new Error("Neuer Text ist weg");
    }
    if (await p.inputValue("#situation")) throw new Error("Gespeichertes steht noch im Formular");
    await p.reload({ waitUntil: "networkidle" });
    if (!(await p.inputValue("#whatWorked"))) throw new Error("Neuer Text übersteht das Neuladen nicht");
  } finally {
    await p.close();
  }
});

await step("Verbindung bleibt still stehen: das Warten ist zu sehen und hat einen Ausweg", async () => {
  await Promise.all(
    [
      { pfad: "reflect", knopf: "Speichern", felder: { "#situation": "Still geblieben", "#personRole": "Rolle" }, zeigt: "Wird gespeichert …" },
      { pfad: "train", knopf: "Dieses Training starten", felder: {}, zeigt: "Wird gestartet …" },
    ].map(async ({ pfad, knopf, felder, zeigt }) => {
      const p = await browser.newPage();
      try {
        // Die Uhr der Seite, damit niemand 20 Sekunden warten muss.
        await p.clock.install();
        await p.goto(`${BASE}/${pfad}`, { waitUntil: "networkidle" });
        for (const [feld, wert] of Object.entries(felder)) await p.fill(feld, wert);
        let still = true;
        await p.route("**/*", (route) => (still && route.request().method() === "POST" ? null : route.continue()));
        await p.getByRole("button", { name: knopf }).first().click();
        await p.getByText(zeigt).waitFor({ timeout: 3000 });
        await p.clock.fastForward(15000);
        if (await p.getByText("Der Server antwortet nicht.").count()) throw new Error("Meldung zu früh");
        await p.clock.fastForward(6000);
        await p.getByText("Der Server antwortet nicht.").waitFor({ timeout: 3000 });
        // Nicht unroute: Das ließe die hängende Anfrage doch noch durch.
        still = false;
        await p.getByRole("button", { name: "Seite neu laden" }).click();
        await p.getByText("Der Server antwortet nicht.").waitFor({ state: "detached" });
        await p.waitForLoadState("networkidle");
        for (const [feld, wert] of Object.entries(felder)) {
          if ((await p.inputValue(feld)) !== wert) throw new Error(`Text weg: ${feld}`);
        }
        // Danach geht es wieder.
        await p.getByRole("button", { name: knopf }).first().click();
        if (pfad === "train") await p.waitForURL("**/train/ses_*");
        else await p.getByText("Gespeichert. Der Eintrag").waitFor();
      } finally {
        await p.close();
      }
    }),
  );
});

await step("Verbindung bleibt beim Löschen und Neuspielen stehen: der Hinweis stimmt", async () => {
  /** Hält Anfragen an. `ankommen`: Der Server führt sie aus, nur die Antwort bleibt aus. */
  const haenge = async (p, ankommen, tippe) => {
    let still = true;
    await p.route("**/*", async (route) => {
      if (!still || route.request().method() !== "POST") return route.continue();
      if (ankommen) await route.fetch({ maxRedirects: 0 });
    });
    await tippe();
    await p.waitForTimeout(500);
    await p.clock.fastForward(21000);
    await p.getByText("Der Server antwortet nicht.").waitFor({ timeout: 3000 });
    still = false;
    await p.getByRole("button", { name: "Seite neu laden" }).click();
    await p.getByText("Der Server antwortet nicht.").waitFor({ state: "detached" });
    await p.waitForLoadState("networkidle");
  };
  const fenster = async (work) => {
    const p = await browser.newPage();
    try {
      await p.clock.install();
      await work(p);
    } finally {
      await p.close();
    }
  };
  await Promise.all(
    [false, true].flatMap((ankommen) => [
      fenster(async (p) => {
        p.on("dialog", (d) => d.accept());
        const name = `Hängt beim Löschen, ${ankommen ? "kommt an" : "kommt nicht an"}`;
        await p.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
        await p.fill("#situation", name);
        await p.fill("#personRole", "Rolle");
        await p.getByRole("button", { name: "Speichern" }).click();
        const knopf = p.getByRole("button", { name: `Notiz löschen: ${name}`, exact: true });
        await knopf.waitFor();
        await haenge(p, ankommen, () => knopf.click());
        if ((await knopf.count()) !== (ankommen ? 0 : 1)) throw new Error(`${name}: falscher Stand nach dem Neuladen`);
        if (ankommen) return;
        await knopf.click();
        await knopf.waitFor({ state: "detached", timeout: 5000 });
      }),
      fenster(async (p) => {
        await starte(p, BASE);
        await bisZumEnde(p, "weak", "ok");
        await zumFeedback(p);
        const knopf = p.getByRole("button", { name: /Diese Stelle neu spielen/ });
        await haenge(p, ankommen, () => knopf.first().click());
        const [neu, fortsetzen] = [await knopf.count(), await p.getByRole("link", { name: "Gespräch fortsetzen" }).count()];
        if (ankommen ? neu || !fortsetzen : !neu || fortsetzen) {
          throw new Error(`Neu spielen, ${ankommen ? "kam an" : "kam nicht an"}: Knöpfe ${neu}, fortsetzen ${fortsetzen}`);
        }
      }),
    ]),
  );
});

await step("Antwort verloren, noch einmal gespeichert: ein Eintrag, nicht zwei", async () => {
  const p = await browser.newPage();
  const anzahl = async (art, feld, wert) =>
    (await (await p.request.get(`${BASE}/api/export`)).json())[art].filter((e) => e[feld] === wert).length;
  // Der Server bekommt die Anfrage, der Browser die Antwort nicht.
  const antwortWeg = () =>
    p.route("**/*", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await route.fetch();
      await route.abort();
    });
  try {
    // Mitten im Speichern neu geladen: der Entwurf ist noch da und wird erneut gesendet.
    await p.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
    await p.fill("#situation", "Einmal, bitte");
    await p.fill("#personRole", "Inhaber Tischlerei");
    await antwortWeg();
    await p.getByRole("button", { name: "Speichern" }).click();
    await p.getByText("Nicht gespeichert.").waitFor();
    await p.unroute("**/*");
    await p.reload({ waitUntil: "networkidle" });
    await p.getByRole("button", { name: "Speichern" }).click();
    await p.getByText("Gespeichert. Der Eintrag").waitFor();
    if ((await anzahl("reflections", "situation", "Einmal, bitte")) !== 1) throw new Error("Notiz doppelt");

    await p.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
    for (const [feld, wert] of [["trigger", "Einmal, bitte"], ["location", "Halle"], ["action", "grüße ich"]]) {
      await p.fill(`#${feld}`, wert);
    }
    await antwortWeg();
    await p.getByRole("button", { name: "Mission speichern" }).click();
    await p.getByText("Nicht gespeichert.").waitFor();
    await p.unroute("**/*");
    await p.getByRole("button", { name: "Mission speichern" }).click();
    await p.getByText("Gespeichert. Die Mission").waitFor();
    if ((await anzahl("missions", "trigger", "Einmal, bitte")) !== 1) throw new Error("Mission doppelt");
  } finally {
    await p.close();
  }
});

await step("Langsames Gerät: früh Gesendetes zählt", async () => {
  // Ohne Service Worker, sonst laufen die Skripte an der Verzögerung vorbei.
  const kontext = await browser.newContext({ serviceWorkers: "block" });
  const p = await kontext.newPage();
  p.on("pageerror", (e) => browserfehler.push(`langsam ${e.message.slice(0, 120)}`));
  try {
    await p.route("**/*.js", async (route) => {
      await new Promise((r) => setTimeout(r, 1200));
      await route.continue().catch(() => {});
    });

    await p.goto(`${BASE}/missions`, { waitUntil: "commit" });
    const vorlage = await p.locator("#template option").nth(1).getAttribute("value");
    await p.selectOption("#template", vorlage);
    for (const [feld, wert] of [["trigger", "Früh gesendet"], ["location", "Halle"], ["action", "grüße ich"]]) {
      await p.fill(`#${feld}`, wert);
    }
    await p.getByRole("button", { name: "Mission speichern" }).click();
    await p.getByText("Gespeichert. Die Mission").waitFor({ timeout: 10000 });
    const { missions } = await (await p.request.get(`${BASE}/api/export`)).json();
    const [mission] = missions.filter((m) => m.trigger === "Früh gesendet");
    if (mission?.templateId !== vorlage || !mission.skillIds.length) throw new Error("Vorlage ging verloren");
  } finally {
    await kontext.close();
  }
});

await step("Tastatur: nach dem Löschen geht es an der richtigen Stelle weiter", async () => {
  const p = await browser.newPage();
  p.on("dialog", (d) => d.accept());
  const fokus = () => p.evaluate(() => document.activeElement?.textContent ?? "");
  try {
    await p.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
    const knopf = p.getByRole("button", { name: "Notiz löschen: Einmal, bitte" });
    await knopf.focus();
    await p.keyboard.press("Enter");
    await knopf.waitFor({ state: "detached" });
    if ((await fokus()) !== "Frühere Notizen") throw new Error(`Fokus: ${(await fokus()).slice(0, 40)}`);

    await p.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
    const karte = p.locator(".card", { hasText: "Früh gesendet" });
    await karte.locator('[name="actualOutcome"]').fill("Gutes Gespräch");
    await p.keyboard.press("Enter");
    await karte.waitFor({ state: "detached" });
    if (!/^Offen \(\d+\)$/.test(await fokus())) throw new Error(`Fokus: ${(await fokus()).slice(0, 40)}`);
  } finally {
    await p.close();
  }
});

await step("Unsichtbare Steuerzeichen aus einer PDF verhindern das Speichern nicht", async () => {
  await page.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
  await page.fill("#situation", "Aus dem\u0000 PDF");
  await page.fill("#personRole", "Inhaber Tischlerei");
  await page.getByRole("button", { name: "Speichern" }).click();
  await page.getByText("Gespeichert. Der Eintrag").waitFor({ timeout: 5000 });
  await page.getByText("Aus dem PDF").first().waitFor();
});

await step("Zu langer Text: Hinweis mit Grenze, nichts wird abgeschnitten", async () => {
  const lang = "Wort ".repeat(500);
  for (const [seite, feld] of [["reflect", "#whatWorked"], ["event", "#audience"], ["missions", "#action"]]) {
    await page.goto(`${BASE}/${seite}`, { waitUntil: "networkidle" });
    await page.fill(feld, lang);
    const { hinweis, text } = await page.$eval(feld, (el) => ({ hinweis: el.validationMessage, text: el.value }));
    if (!hinweis.includes("Höchstens 2000")) throw new Error(`/${seite}: "${hinweis}"`);
    if (text !== lang) throw new Error(`/${seite}: Text wurde gekürzt`);
    await page.fill(feld, "Kurz.");
    if (!(await page.$eval(feld, (el) => el.checkValidity()))) throw new Error(`/${seite}: Sperre bleibt`);
    await page.fill(feld, "");
  }
});

await step("Viele Zeilenumbrüche knapp unter der Grenze: gespeichert, wie eingegeben", async () => {
  // Beim Senden macht der Browser aus jedem Umbruch zwei Zeichen.
  const text = `${"Stichpunkt\n".repeat(180)}Ende`;
  await page.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
  await page.fill("#situation", "Viele Umbrüche");
  await page.fill("#personRole", "Inhaber Tischlerei");
  await page.fill("#whatWorked", text);
  await page.getByRole("button", { name: "Speichern" }).click();
  await page.getByText("Gespeichert. Der Eintrag").or(page.getByText("Nicht gespeichert.")).waitFor();
  const { reflections } = await (await page.request.get(`${BASE}/api/export`)).json();
  const notiz = reflections.find((e) => e.situation === "Viele Umbrüche");
  await page.evaluate(() => sessionStorage.clear());
  if (!notiz) throw new Error("Nicht gespeichert");
  if (notiz.whatWorked !== text) throw new Error(`${notiz.whatWorked.length} statt ${text.length} Zeichen`);
});

await step("Hell und dunkel: Text und Platzhalter sind lesbar", async () => {
  await Promise.all(
    ["light", "dark"].flatMap((colorScheme) =>
      ["", "train", "event", "missions", "reflect", "daten", "personas"].map(async (pfad) => {
        const p = await browser.newPage({ colorScheme });
        await p.goto(`${BASE}/${pfad}`, { waitUntil: "networkidle" });
        const { schwach, schema } = await p.evaluate(kontrast);
        await p.close();
        if (!schema.includes("dark")) throw new Error("Bedienelemente des Browsers bleiben hell");
        if (schwach.length) throw new Error(`/${pfad} ${colorScheme}: ${schwach[0]}`);
      }),
    ),
  );
});

await step("Doppelte Schriftgröße: Text wächst mit, nichts läuft über", async () => {
  // Die Einstellung des Browsers, nicht der Zoom.
  const gross = await chromium.launch({
    ...(EXECUTABLE ? { executablePath: EXECUTABLE } : {}),
    args: ["--blink-settings=defaultFontSize=32"],
  });
  try {
    await Promise.all(
      [1280, 360].flatMap((width) =>
        ["", "train", "event", "missions", "reflect", "daten", "personas", "offline.html"].map(async (pfad) => {
          const p = await gross.newPage({ viewport: { width, height: 800 } });
          await p.goto(`${BASE}/${pfad}`, { waitUntil: "networkidle" });
          // Jedes Gerät hat eine andere Schriftart. Diese hier ist breiter als üblich,
          // und nicht jeder Browser kann deutsche Silben trennen.
          await p.addStyleTag({ content: "* { letter-spacing: 0.09em !important; hyphens: none !important }" });
          const { schrift, ueber } = await p.evaluate(() => ({
            schrift: getComputedStyle(document.body).fontSize,
            ueber: document.documentElement.scrollWidth - innerWidth,
          }));
          if (schrift !== "32px") throw new Error(`/${pfad}: Schrift bleibt bei ${schrift}`);
          if (ueber > 0) throw new Error(`/${pfad} bei ${width}: ${ueber} px zu breit`);
        }),
      ),
    );
  } finally {
    await gross.close();
  }
});

await step("Statische Dateien behält der Browser, Seiten und Service Worker nie", async () => {
  const html = await (await page.request.get(BASE)).text();
  const dateien = [...new Set([...html.matchAll(/\/_next\/static\/[^"'\\ ]+/g)].map((m) => m[0]))];
  if (dateien.length < 2) throw new Error("Keine statischen Dateien auf der Startseite gefunden");
  for (const datei of dateien) {
    const kopf = (await page.request.get(BASE + datei)).headers()["cache-control"] ?? "";
    if (!kopf.includes("immutable") || !kopf.includes("max-age=31536000")) {
      throw new Error(`${datei.slice(0, 50)}: ${kopf || "ohne cache-control"}`);
    }
  }
  // Was sich ändern kann, darf nie ein Jahr lang im Browser liegen.
  for (const pfad of ["/", "/train", "/sw.js", "/manifest.webmanifest", "/offline.html", "/icon-192.png"]) {
    const kopf = (await page.request.get(BASE + pfad)).headers()["cache-control"] ?? "";
    if (kopf.includes("immutable")) throw new Error(`${pfad} gilt als unveränderlich: ${kopf}`);
  }
  // Die Regeldatei selbst ist keine Seite.
  const regeln = await page.request.get(`${BASE}/_headers`);
  if (regeln.ok() && (await regeln.text()).includes("Cache-Control")) throw new Error("/_headers wird ausgeliefert");
});

await step("Jede Seite hat ihren eigenen Titel", async () => {
  const titel = new Map();
  for (const pfad of ["", "train", "event", "missions", "reflect", "daten", "personas", "gibtesnicht"]) {
    await page.goto(`${BASE}/${pfad}`, { waitUntil: "domcontentloaded" });
    const t = await page.title();
    if (!t.endsWith(" · Kommunikationstraining")) throw new Error(`/${pfad}: Titel „${t}“`);
    if (/[\u2013\u2014]/.test(t)) throw new Error(`/${pfad}: Gedankenstrich im Titel`);
    if (titel.has(t)) throw new Error(`/${pfad} heißt wie /${titel.get(t)}: ${t}`);
    titel.set(t, pfad);
  }
});

await step("Tagesplan sagt auch ohne Bildschirm, was erledigt und was offen ist", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  const text = await page.locator("main li .sr-only").evaluateAll((els) => els.map((el) => el.textContent.trim()));
  if (text.length !== 4) throw new Error(`${text.length} statt 4 Angaben: ${text.join("|")}`);
  if (!text.every((t) => t === "Erledigt:" || t === "Offen:")) throw new Error(text.join("|"));
  // Dasselbe wie das sichtbare Zeichen daneben.
  const zeichen = await page.locator("main li [aria-hidden]").evaluateAll((els) => els.map((el) => el.textContent.trim()));
  text.forEach((t, i) => {
    if ((t === "Erledigt:") !== (zeichen[i] === "✓")) throw new Error(`Schritt ${i + 1}: ${t} neben ${zeichen[i]}`);
  });
});

await step("Verändertes Formular: Werte außerhalb der Skala kommen nicht in die Kalibrierung", async () => {
  const exportiert = async () => (await page.request.get(`${BASE}/api/export`)).json();
  await page.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
  await page.fill("#trigger", "ich die Skala verlasse");
  await page.fill("#location", "Prüfstand Skala");
  await page.fill("#action", "trage ich eine unmögliche Zahl ein");
  // So kommt es nur aus einem veränderten Formular an: Der Browser prüft sonst vorher.
  await page.$eval("#dis", (el) => {
    el.removeAttribute("max");
    el.value = "99";
  });
  await page.click('button:has-text("Mission speichern")');
  await page.getByRole("alert").filter({ hasText: "Nicht gespeichert" }).waitFor({ timeout: 8000 });
  if ((await exportiert()).missions.some((m) => m.location === "Prüfstand Skala")) {
    throw new Error("Mission trotz unmöglicher Zahl gespeichert");
  }
  // Die Eingaben stehen noch da. Mit einer gültigen Zahl geht dasselbe Formular durch.
  if ((await page.inputValue("#location")) !== "Prüfstand Skala") throw new Error("Eingaben verloren");
  await page.fill("#dis", "7");
  await page.click('button:has-text("Mission speichern")');
  await page.getByText("Gespeichert. Die Mission steht unten unter Offen.").waitFor({ timeout: 8000 });
  const daten = await exportiert();
  const mission = daten.missions.filter((m) => m.location === "Prüfstand Skala");
  if (mission.length !== 1) throw new Error(`${mission.length} Missionen statt einer`);
  const vorhersage = daten.calibrations.filter((c) => c.missionId === mission[0].id);
  if (vorhersage.length !== 1 || vorhersage[0].predictedDiscomfort !== 7) {
    throw new Error(`Vorhersage: ${JSON.stringify(vorhersage.map((c) => c.predictedDiscomfort))}`);
  }
  if (daten.calibrations.some((c) => c.predictedDiscomfort > 10)) throw new Error("Wert über der Skala gespeichert");
});

await step("Veranstaltung mit unbekannter Art: die Seite bleibt benutzbar, Löschen geht", async () => {
  // So ein Eintrag entsteht nur an der App vorbei. Früher brach damit die Seite ab,
  // auf der auch der Knopf zum Löschen steht.
  const sql = datenbank();
  try {
    sql.run(
      `insert into events (id, user_id, title, type, event_date, created_at)
        values ('evt_e2e_art', 'me', 'Fremde Art', 'gibt-es-nicht', ?, ?)`,
      Date.parse(`${inTagen(0)}T00:00:00Z`),
      Date.now(),
    );
    await page.goto(`${BASE}/event`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Fremde Art" }).waitFor({ timeout: 8000 });
    await page.getByRole("heading", { name: "Trainings davor" }).waitFor();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Entfernen: Fremde Art" }).click();
    await page.getByRole("heading", { name: "Fremde Art" }).waitFor({ state: "detached", timeout: 8000 });
    if (sql.all("select id from events where id = 'evt_e2e_art'").length) throw new Error("Nicht gelöscht");
  } finally {
    sql.run("delete from events where id = 'evt_e2e_art'");
    sql.close();
  }
});

await step("Viele offene Einträge: drei stehen da, der Rest ist eingeklappt und lässt sich ausfüllen", async () => {
  const sql = datenbank();
  const nummern = [1, 2, 3, 4, 5];
  try {
    for (const i of nummern) {
      // Älter als alles, was die Schritte davor angelegt haben.
      const zeit = Date.parse("2026-01-10") - i * 86400000;
      sql.run("insert into missions (id, trigger, location, action, created_at) values (?, 'x', 'y', 'z', ?)", `mis_viele_${i}`, zeit);
      sql.run("insert into mission_calibrations (id, mission_id) values (?, ?)", `cal_viele_${i}`, `mis_viele_${i}`);
      sql.run(
        "insert into reflections (id, situation, person_role, read_interest_estimate, occurred_at) values (?, 'Viele', 'Rolle', 5, ?)",
        `ref_viele_${i}`,
        zeit,
      );
    }
    for (const [pfad, knopf, mehr, feld, wert] of [
      ["/", "Ergebnis speichern", "Weitere offene Missionen", "out-mis_viele_5", "Kurzes Gespräch"],
      ["/reflect", "Nachtragen", "Weitere Einschätzungen", "act-ref_viele_5", "4"],
    ]) {
      await page.goto(BASE + pfad, { waitUntil: "networkidle" });
      const knoepfe = page.getByRole("button", { name: knopf, exact: true });
      if ((await knoepfe.count()) !== 3) throw new Error(`${pfad}: ${await knoepfe.count()} Formulare offen statt 3`);
      const rest = page.locator("summary", { hasText: mehr });
      const zahl = async () => Number(/\((\d+)\)/.exec(await rest.innerText())[1]);
      const vorher = await zahl();
      await rest.click();
      await page.locator(`[id="${feld}"]`).fill(wert);
      await page.locator(`form:has([id="${feld}"]) button[type=submit]`).click();
      await page.locator(`[id="${feld}"]`).waitFor({ state: "detached", timeout: 8000 });
      if ((await zahl()) !== vorher - 1) throw new Error(`${pfad}: Zahl stimmt nach dem Speichern nicht`);
      if ((await knoepfe.count()) !== vorher + 2) throw new Error(`${pfad}: Liste klappt nach dem Speichern zu`);
    }
    // Eine Einschätzung ist weg, die vierte rückt aus der Klappe nach oben. Ihr Text bleibt.
    const felder = page.locator('[id^="act-"]:not(p)');
    const [erste, vierte] = await Promise.all([0, 3].map((n) => felder.nth(n).getAttribute("id")));
    await page.locator(`[id="${vierte}"]`).fill("7");
    await page.locator(`[id="${erste}"]`).fill("3");
    await page.locator(`form:has([id="${erste}"]) button[type=submit]`).click();
    await page.locator(`[id="${erste}"]`).waitFor({ state: "detached", timeout: 8000 });
    await page.waitForTimeout(300);
    const text = await page.locator(`[id="${vierte}"]`).inputValue();
    if (text !== "7") throw new Error(`Angefangene Einschätzung weg: "${text}"`);
  } finally {
    for (const i of nummern) {
      sql.run("delete from mission_calibrations where id = ?", `cal_viele_${i}`);
      sql.run("delete from missions where id = ?", `mis_viele_${i}`);
      sql.run("delete from reflections where id = ?", `ref_viele_${i}`);
    }
    sql.close();
  }
});

// Bewusst als letzter Schritt: er raeumt die Daten der vorherigen Schritte ab.
await step("Löschen entfernt tatsächlich alle eigenen Daten", async () => {
  const before = await (await page.request.get(`${BASE}/api/export`)).json();
  if (before.missions.length === 0) throw new Error("Testdaten fehlen, Löschen wäre aussagelos");

  // Der Browser räumt vor dem Senden auf. Geht die Antwort verloren, läge sonst eine
  // angefangene Notiz noch da, obwohl auf dem Server alles gelöscht ist.
  await page.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
  await page.fill("#whatWorked", "Darf nicht bleiben");
  await page.goto(`${BASE}/daten`, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.setItem("persona-pruefung", "{}"));
  await page.fill("#confirm", "LOESCHEN");
  await page.route("**/daten", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await page.click('button:has-text("Alle eigenen Daten löschen")');
  await page.getByText("Nicht gespeichert.").or(page.getByText("Nicht gelöscht.")).first().waitFor();
  const rest = await page.evaluate(() =>
    [...Object.keys(sessionStorage), ...Object.keys(localStorage)].filter((k) => /^entwurf:|^persona/.test(k)),
  );
  if (rest.length) throw new Error(`Noch im Browser: ${rest.join(", ")}`);
  await page.unroute("**/daten");

  await page.click('button:has-text("Alle eigenen Daten löschen")');
  await page.waitForTimeout(1500);

  const after = await (await page.request.get(`${BASE}/api/export`)).json();
  for (const key of ["sessions", "turns", "evaluations", "rueckfragen", "missions", "calibrations", "reflections", "progress", "events"]) {
    if (after[key].length !== 0) throw new Error(`${key} nicht geleert: ${after[key].length}`);
  }

  // Die Wissensbasis muss bleiben, sonst waere die App leer statt zurueckgesetzt.
  await page.goto(`${BASE}/train`, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("Kaffeeschlange")) throw new Error("Wissensbasis wurde mitgelöscht");
});

await step("Keine Fehler im Browser gemeldet", async () => {
  // Fängt auch Ladefehler von React (418), die man der Seite nicht ansieht.
  if (browserfehler.length) throw new Error([...new Set(browserfehler)].join("; "));
});

await browser.close();

console.log(results.join("\n"));
console.log(`\n${results.length - failures} von ${results.length} bestanden.`);
process.exit(failures > 0 ? 1 : 0);
