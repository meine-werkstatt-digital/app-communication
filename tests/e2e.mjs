/**
 * Durchlauf durch die Kernwege im echten Browser.
 *
 *   npm run build && npm start &      (mit gesetzter DATABASE_URL)
 *   npm run e2e
 *
 * Prüft die Wege, die ohne API-Key funktionieren: Missionen, Kalibrierung,
 * Reflexion, Szenarienauswahl, Sessionstart. Die Simulation selbst braucht
 * einen Key und wird von scripts/smoke.ts geprüft.
 */
import { chromium } from "playwright";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";
const EXECUTABLE = process.env.PLAYWRIGHT_CHROMIUM ?? undefined;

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

const browser = await chromium.launch(EXECUTABLE ? { executablePath: EXECUTABLE } : {});
const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });

await step("Dashboard lädt", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  if (!(await page.getByText("15 Minuten Training").isVisible())) throw new Error("Karte fehlt");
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

await step("Mission auflösen schreibt die Realität", async () => {
  await page.fill('input[name="actualOutcome"]', "Sie hat gelacht, wir haben 10 Minuten geredet");
  await page.fill('input[name="actualDiscomfort"]', "3");
  await page.click('button:has-text("Auflösen")');
  await page.waitForTimeout(1200);
  await page.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
  if (!(await page.getByText("Erwartet: 8 / Erlebt: 3").first().isVisible())) {
    throw new Error("Kalibrierung nicht sichtbar");
  }
});

await step("Kalibrierung nennt Unsicherheit statt Trend", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("reichen")) throw new Error("Keine Unsicherheitsangabe");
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
  await page.selectOption("#template", { label: "Level 4: Bei einem Thema bleiben" });
  await page.fill("#trigger", "beim nächsten Gespräch merke, dass ich abschweife");
  await page.fill("#location", "egal wo");
  await page.fill("#action", "bleibe ich drei Fragen lang beim selben Thema");
  await page.fill("#dis", "4");
  await page.click('button:has-text("Mission speichern")');
  await page.waitForTimeout(1200);

  await page.goto(`${BASE}/train`, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("offene Mission")) {
    throw new Error("Begründung nennt die offene Mission nicht");
  }
});

await step("Fähigkeiten melden fehlende Datenbasis", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("Noch keine bewerteten Gespräche")) {
    throw new Error("Keine Aussage zur Datenlage der Fähigkeiten");
  }
});

await step("Veranstaltung anlegen erzeugt eine Vorbereitung", async () => {
  await page.goto(`${BASE}/event`, { waitUntil: "networkidle" });
  await page.fill("#title", "Ostdeutscher Unternehmertag");
  await page.fill("#eventDate", new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
  await page.selectOption("#type", "unternehmertag");
  await page.fill("#goal", "Drei Betriebe kennenlernen, ein Folgetermin");
  await page.click('button:has-text("Vorbereitung erzeugen")');
  await page.waitForTimeout(1200);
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

await step("Nicht gewinnbare Szenarien sind sichtbar", async () => {
  await page.goto(`${BASE}/train`, { waitUntil: "networkidle" });
  const count = await page.locator("text=nicht gewinnbar").count();
  if (count < 2) throw new Error(`nur ${count} nicht gewinnbare Szenarien`);
});

await step("Session startet und zeigt das Gespräch", async () => {
  // Das Szenario kann doppelt vorkommen: einmal als Vorschlag, einmal in der Liste.
  await page.locator('form:has(input[value="sc_kaffeeschlange"]) button').first().click();
  await page.waitForURL("**/train/ses_*", { timeout: 15000 });
  if (!(await page.getByPlaceholder(/Löschen ist bewusst deaktiviert/).isVisible())) {
    throw new Error("Eingabefeld fehlt");
  }
});

await step("Fehlender API-Key wird verständlich gemeldet", async () => {
  if (process.env.ANTHROPIC_API_KEY) return; // mit Key greift stattdessen smoke.ts
  await page.fill("textarea", "Ganz schön voll hier. Waren Sie letztes Jahr auch da?");
  await page.click('button:has-text("Senden")');
  await page.waitForTimeout(2500);
  const text = await page.textContent("main");
  if (!text.includes("ANTHROPIC_API_KEY")) throw new Error("Kein verständlicher Hinweis");
});

await browser.close();

console.log(results.join("\n"));
console.log(`\n${results.length - failures} von ${results.length} bestanden.`);
process.exit(failures > 0 ? 1 : 0);
