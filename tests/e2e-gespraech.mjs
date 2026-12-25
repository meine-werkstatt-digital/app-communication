/**
 * Der Gespraechsweg von Anfang bis Feedback, im echten Browser.
 *
 *   npm start            (in .dev.vars: AI_PROVIDER=fake)
 *   npm run e2e:gespraech
 *
 * Dieser Weg war bisher als einziger nicht getestet, weil er einen API-Key
 * brauchte. Mit AI_PROVIDER=fake laeuft er ohne Key und ohne Kosten durch
 * (E42). Geprueft wird die Verdrahtung, nicht die Qualitaet des Modells:
 *
 *   - der verdeckte Zustandsblock darf nie im Browser landen
 *   - der gestreamte Text muss zeichengleich mit dem gespeicherten sein
 *   - der Zustand muss fallen und die Figur das Gespraech beenden koennen
 *   - die Bewertung darf die Seite nicht blockieren
 *   - jeder Beleg muss woertlich im Transkript stehen
 *   - im sichtbaren Feedbacktext darf keine Zahl stehen
 *
 * Ob ein echtes Modell den Zustand ehrlich fallen laesst, sagt dieser Test
 * nicht. Das bleibt npm run smoke.
 */
import { chromium } from "playwright";
import { datenbank } from "./datenbank.mjs";
import { pruefeAufHandy } from "./mobil.mjs";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const EXECUTABLE = process.env.PLAYWRIGHT_CHROMIUM ?? undefined;
/** Ordner für Handy-Bildschirmfotos, nur zum Ansehen. */
const BILDER = process.env.E2E_SCREENSHOTS;
const handy = (url, name) => pruefeAufHandy(browser, url, { bilder: BILDER, name });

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

const health = await (await fetch(`${BASE}/api/health`)).json();
if (health.checks?.ai?.anbieter !== "fake") {
  console.error(
    `Dieser Test braucht einen Server mit AI_PROVIDER=fake. Gemeldet wird: ${health.checks?.ai?.anbieter}`,
  );
  process.exit(1);
}

const browser = await chromium.launch(EXECUTABLE ? { executablePath: EXECUTABLE } : {});
const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
const browserfehler = [];
page.on("pageerror", (e) => browserfehler.push(`${page.url()} ${e.message.slice(0, 120)}`));

let sessionUrl = null;

await step("Gespräch starten", async () => {
  await page.goto(`${BASE}/train`, { waitUntil: "networkidle" });
  await page.locator('form:has(input[value="sc_kaffeeschlange"]) button').first().click();
  await page.waitForURL("**/train/ses_*", { timeout: 15000 });
  sessionUrl = page.url();
});

await step("Unbrauchbare Beiträge werden abgewiesen, bevor sie etwas kosten", async () => {
  const id = sessionUrl.split("/train/")[1];
  const post = async (data) =>
    (await page.request.post(`${BASE}/api/sessions/${id}/turn`, { data })).status();
  const faelle = [
    [{}, 400],
    [{ message: "   " }, 400],
    [{ message: "x".repeat(5000) }, 400],
    // Derselbe Beitrag noch einmal nach einem Funkloch: der Server ist weiter.
    [{ message: "Hallo", turnIndex: 4 }, 412],
  ];
  for (const [data, erwartet] of faelle) {
    const status = await post(data);
    if (status !== erwartet) throw new Error(`${JSON.stringify(data).slice(0, 40)}: ${status}`);
  }
  const daten = await (await page.request.get(`${BASE}/api/export`)).json();
  if (daten.turns.length) throw new Error("Abgewiesener Beitrag wurde gespeichert");
});

await step("Nur geöffnet zählt nicht als geübt", async () => {
  const start = await browser.newPage();
  try {
    await start.goto(BASE, { waitUntil: "networkidle" });
    const text = await start.innerText("main");
    if (!text.includes("Heute noch keins.")) throw new Error("Tagesplan hakt ein leeres Gespräch ab");
    if (text.includes("Letzte Gespräche")) throw new Error("Leeres Gespräch steht in der Liste");
  } finally {
    await start.close();
  }
});

await step("Während der Auswertung nimmt das Gespräch nichts an", async () => {
  const sql = datenbank();
  const id = sessionUrl.split("/train/")[1];
  try {
    sql.run("insert into evaluation_jobs (id, session_id, status, started_at) values ('job_e2e', ?, 'running', ?)", id, Date.now());
    const res = await page.request.post(`${BASE}/api/sessions/${id}/turn`, { data: { message: "Hallo" } });
    if (res.status() !== 409) throw new Error(`Erwartet 409, bekommen ${res.status()}`);
  } finally {
    sql.run("delete from evaluation_jobs where id = 'job_e2e'");
    sql.close();
  }
});

await step("Neu geladen, während die Figur antwortet: warten statt doppelt schreiben", async () => {
  const sql = datenbank();
  const id = sessionUrl.split("/train/")[1];
  const zug = (index, wer, text) =>
    sql.run(
      "insert into session_turns (id, session_id, turn_index, speaker, content, created_at) values (?, ?, ?, ?, ?, ?)",
      `trn_e2e_${index}`, id, index, wer, text, Date.now(),
    );
  const andere = await browser.newPage();
  try {
    zug(0, "user", "Sind Sie öfter hier?");
    await andere.goto(sessionUrl);
    await andere.getByText("Figur antwortet").waitFor();
    if (await andere.locator("#beitrag").isEnabled()) throw new Error("Feld ist offen");

    const res = await andere.request.post(`${BASE}/api/sessions/${id}/turn`, {
      data: { message: "Noch ein Satz", turnIndex: 1 },
    });
    if (res.status() !== 423) throw new Error(`Erwartet 423, bekommen ${res.status()}`);

    zug(1, "persona", "Zum ersten Mal.");
    await andere.getByText("Zum ersten Mal.").waitFor({ timeout: 8000 });
    await andere.locator("#beitrag:enabled").waitFor();
  } finally {
    sql.run("delete from session_turns where id like 'trn_e2e_%'");
    sql.close();
    await andere.close();
  }
});

await step("Gelöscht bleibt gelöscht, auch wenn noch eine Antwort läuft", async () => {
  const sql = datenbank();
  const andere = await browser.newPage();
  try {
    await andere.goto(`${BASE}/train`, { waitUntil: "networkidle" });
    await andere.locator('form:has(input[value="sc_kaffeeschlange"]) button').first().click();
    await andere.waitForURL("**/train/ses_*");
    const id = andere.url().split("/train/")[1];
    const res = await fetch(`${BASE}/api/sessions/${id}/turn`, {
      method: "POST",
      body: JSON.stringify({ message: "Guten Tag." }),
    });
    const strom = res.body.getReader();
    await strom.read();
    sql.run("delete from session_turns where session_id = ?", id);
    sql.run("delete from user_sessions where id = ?", id);
    while (!(await strom.read()).done);
    const [{ n }] = sql.all("select count(*) n from session_turns where session_id = ?", id);
    if (n !== 0) throw new Error("Antwort wurde nach dem Löschen gespeichert");
  } finally {
    sql.close();
    await andere.close();
  }
});

await step("Nach der Frist geht ein Gespräch ganz, nie halb", async () => {
  const sql = datenbank();
  const andere = await browser.newPage();
  try {
    const vor = (tage) => Date.now() - tage * 86400000;
    sql.run(
      `insert into user_sessions (id, scenario_id, persona_id, target_skill_ids, started_at)
        select 'ses_e2e_alt', id, persona_ids->>0, target_skills, ?
        from scenarios where id = 'sc_kaffeeschlange'`,
      vor(95),
    );
    for (const [index, wer, tage] of [[0, "user", 95], [1, "persona", 95], [2, "user", 1], [3, "persona", 1]]) {
      sql.run(
        `insert into session_turns (id, session_id, turn_index, speaker, content, created_at)
          values (?, 'ses_e2e_alt', ?, ?, 'Ein Satz.', ?)`,
        `trn_e2e_alt_${index}`, index, wer, vor(tage),
      );
    }
    await andere.goto(`${BASE}/daten`, { waitUntil: "networkidle" });
    const knopf = andere.getByRole("button", { name: /Alte Gesprächsverläufe löschen/ });
    andere.on("dialog", (d) => d.accept());

    // Ohne Netz: Meldung an Ort und Stelle statt einer Fehlerseite.
    await andere.context().setOffline(true);
    await knopf.click();
    await andere.getByText("Nicht gelöscht.").waitFor();
    await andere.context().setOffline(false);

    await knopf.click();
    await knopf.waitFor({ state: "detached" });
    await andere.goto(`${BASE}/train/ses_e2e_alt/feedback`, { waitUntil: "networkidle" });
    await andere.getByText("Der Wortlaut wurde nach der Aufbewahrungsfrist gelöscht.").waitFor();
    if (await andere.getByRole("link", { name: "Gespräch fortsetzen" }).count()) {
      throw new Error("Fortsetzen angeboten");
    }
  } finally {
    sql.run("delete from session_turns where session_id = 'ses_e2e_alt'");
    sql.run("delete from user_sessions where id = 'ses_e2e_alt'");
    sql.close();
    await andere.close();
  }
});

await step("Neuladen verliert den getippten Satz nicht", async () => {
  await page.goto(sessionUrl, { waitUntil: "networkidle" });
  await page.fill("#beitrag", "Noch nicht gesendet");
  await page.reload({ waitUntil: "networkidle" });
  if ((await page.inputValue("#beitrag")) !== "Noch nicht gesendet") throw new Error("Satz ist weg");
});

await step("Bricht die Verbindung ab, bleibt die Antwort erhalten", async () => {
  const andere = await browser.newPage();
  try {
    await andere.goto(`${BASE}/train`, { waitUntil: "networkidle" });
    await andere.locator('form:has(input[value="sc_kaffeeschlange"]) button').first().click();
    await andere.waitForURL("**/train/ses_*");
    const abbruch = new AbortController();
    const res = await fetch(`${BASE}/api/sessions/${andere.url().split("/train/")[1]}/turn`, {
      method: "POST",
      body: JSON.stringify({ message: "Guten Tag, ganz schön voll hier." }),
      signal: abbruch.signal,
    });
    await res.body.getReader().read();
    abbruch.abort();
    await andere.waitForTimeout(800);
    await andere.reload({ waitUntil: "networkidle" });
    if ((await andere.locator(".bubble.persona").count()) !== 1) throw new Error("Antwort ist verloren");

    // Ein eigener Beitrag ist zu wenig. Dann führt der Weg zurück ins Gespräch.
    await andere.goto(`${andere.url()}/feedback`, { waitUntil: "networkidle" });
    if (await andere.getByRole("button", { name: "Gespräch auswerten" }).count()) {
      throw new Error("Auswertung angeboten, die abgelehnt würde");
    }
    await andere.getByRole("link", { name: "Gespräch fortsetzen" }).click();
    await andere.waitForURL(/\/train\/ses_[^/]*$/);
  } finally {
    await andere.close();
  }
});

await step("Senden während der Aufnahme lässt keinen Satz im Feld zurück", async () => {
  // Echte Browser liefern nach dem Stoppen das letzte Ergebnis nach.
  const stimme = await browser.newPage();
  await stimme.addInitScript(() => {
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      melde(isFinal) {
        this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: "guten Tag" }], { isFinal })] });
      }
      start() { setTimeout(() => this.melde(false), 30); }
      stop() { setTimeout(() => { this.melde(true); this.onend?.(); }, 100); }
      abort() { setTimeout(() => this.onend?.(), 10); }
    };
  });
  try {
    await stimme.goto(`${BASE}/train`, { waitUntil: "networkidle" });
    await stimme.locator('form:has(input[value="sc_kaffeeschlange"]) button').first().click();
    await stimme.waitForURL("**/train/ses_*");
    await stimme.getByLabel("Sprechen statt tippen").check();
    await stimme.getByRole("button", { name: "Sprechen", exact: true }).click();
    await stimme.getByRole("button", { name: "Senden" }).click();
    await stimme.locator(".bubble.persona:not([aria-hidden])").waitFor();
    await stimme.waitForTimeout(300);
    const rest = await stimme.inputValue("textarea");
    if (rest) throw new Error(`Im Feld steht noch: ${rest}`);
  } finally {
    await stimme.close();
  }
});

async function sendeBeitrag(text) {
  await page.fill("textarea", text);
  await page.click('button:has-text("Senden")');
  // Warten, bis das Feld wieder frei ist oder das Gespraech endet. Der
  // Sendeknopf taugt dafuer nicht: bei leerem Feld bleibt er gesperrt.
  await page.waitForFunction(() => {
    const feld = document.querySelector("#beitrag");
    return !feld || !feld.disabled;
  });
  await page.waitForTimeout(100);
}

const BEITRAEGE = [
  // Das lange Wort prüft nebenbei, dass Zitat und Vergleich am Handy umbrechen.
  "Ganz schön voll hier. Sind Sie öfter auf dem Handwerksunternehmertagveranstaltungsgelände?",
  "Dachdecker also. Was ist bei Ihnen gerade das größte Thema im Betrieb?",
  "Verstehe. Was passiert denn mit Anfragen, für die gerade keine Kapazität da ist?",
  "Und wie viele von den Angeboten bleiben dann unbeantwortet liegen?",
  "Das klingt nach einer Menge verlorener Aufträge.",
];

await step("Gesprächsübung passt auf 390 und 360 px", async () => {
  await sendeBeitrag(BEITRAEGE[0]);
  await handy(sessionUrl, "gespraech");
});

await step("Nach dem Senden bleibt der Fokus im Eingabefeld", async () => {
  await sendeBeitrag(BEITRAEGE[1]);
  const id = await page.evaluate(() => document.activeElement?.id);
  if (id !== "beitrag") throw new Error(`Fokus liegt auf: ${id || "body"}`);
});

await step("Die Figur antwortet auf jeden Beitrag", async () => {
  for (const beitrag of BEITRAEGE.slice(2)) {
    if (await page.locator("text=Das Gespräch ist beendet").isVisible().catch(() => false)) break;
    await sendeBeitrag(beitrag);
  }
  const blasen = await page.locator(".bubble.persona").count();
  if (blasen < 3) throw new Error(`Nur ${blasen} Antworten der Figur`);
});

await step("Der verdeckte Zustand landet nie im Browser", async () => {
  // Der wichtigste Test der Datei. Faellt der Stromfilter aus, sieht der
  // Nutzer die Innereien der Simulation und das Training ist wertlos.
  const text = await page.textContent("main");
  for (const wort of ["<zustand>", "</zustand>", "ends_conversation", "skepticism", '"interest"']) {
    if (text.includes(wort)) throw new Error(`"${wort}" ist im sichtbaren Text gelandet`);
  }
});

await step("Die Figur beendet das Gespräch von selbst", async () => {
  for (let i = 0; i < 4; i++) {
    if (await page.locator("text=Das Gespräch ist beendet").isVisible().catch(() => false)) return;
    await sendeBeitrag("Und wie lösen Sie das im Moment?");
  }
  throw new Error("Die Figur ist nie ausgestiegen, obwohl der Zustand unter die Schwelle fällt");
});

await step("Der gestreamte Text steht zeichengleich im Transkript", async () => {
  const sessionId = sessionUrl.split("/train/")[1].split(/[/?]/)[0];
  const daten = await (await page.request.get(`${BASE}/api/export`)).json();
  const zuege = daten.turns.filter((t) => t.sessionId === sessionId && t.speaker === "persona");
  if (zuege.length === 0) throw new Error("Keine gespeicherten Antworten der Figur");

  for (const zug of zuege) {
    if (zug.content.includes("<zustand>")) {
      throw new Error("Der Zustandsblock wurde mitgespeichert statt abgeschnitten");
    }
    if (zug.personaState === null) throw new Error("Kein verdeckter Zustand gespeichert");
  }

  const letzter = zuege.at(-1);
  if (letzter.personaState.interest > 3 && letzter.personaState.patience > 3) {
    throw new Error("Der verdeckte Zustand ist über das Gespräch nicht gefallen");
  }
});

await step("Die Bewertung blockiert die Seite nicht", async () => {
  await page.goto(`${sessionUrl}/feedback`, { waitUntil: "networkidle" });
  const start = Date.now();
  await page.click('button:has-text("Gespräch auswerten")');
  // Die Antwort auf den Startknopf muss sofort kommen, nicht erst wenn das
  // Modell fertig ist. Genau das war vorher das Problem (E40).
  await page.waitForSelector("text=Wird ausgewertet", { timeout: 5000 });
  const dauer = Date.now() - start;
  if (dauer > 5000) throw new Error(`Der Start hat ${dauer} ms gedauert, das blockiert`);
});

await step("Das Ergebnis erscheint ohne Zutun", async () => {
  await page.waitForSelector(".quote", { timeout: 60000 });
});

await step("Jeder Beleg steht wörtlich im Transkript", async () => {
  const sessionId = sessionUrl.split("/train/")[1].split(/[/?]/)[0];
  const daten = await (await page.request.get(`${BASE}/api/export`)).json();
  const eigene = daten.turns
    .filter((t) => t.sessionId === sessionId && t.speaker === "user")
    .map((t) => t.content);

  const belege = await page.locator(".quote").allTextContents();
  if (belege.length === 0) throw new Error("Keine Befunde geschrieben");

  for (const roh of belege) {
    const beleg = roh.replace(/^[„"]|[“"]$/g, "").trim();
    if (!eigene.some((t) => t.includes(beleg))) {
      throw new Error(`Beleg steht nicht im Transkript: ${beleg}`);
    }
  }
});

await step("Im sichtbaren Feedbacktext steht keine Zahl", async () => {
  // Regel 2 aus CLAUDE.md. Werte gehoeren in das aufklappbare Feld, nicht in
  // den Fliesstext.
  const karten = await page.locator(".card:has(.quote)").all();
  for (const karte of karten) {
    const beobachtung = await karte.locator("p").first().textContent();
    if (/\d+(\[.,]\d+)?\s*(von\s*10|Punkte|\/\s*10)/.test(beobachtung ?? "")) {
      throw new Error(`Zahlenwert im Fließtext: ${beobachtung}`);
    }
  }
  const details = await page.locator("details.scores").count();
  if (details === 0) throw new Error("Der Zahlenwert ist nicht eingeklappt hinterlegt");
});

await step("Vor dem eigenen Versuch: Hinweis zum Replay, kein Beispielsatz", async () => {
  const hinweis = await page.locator(".replay-hint").first().textContent();
  if (!/ersetzt die aktuelle Bewertung/.test(hinweis ?? "")) throw new Error(`Hinweis: ${hinweis}`);
  if (await page.locator(".alternative").count()) {
    throw new Error("Beispielsatz sichtbar, bevor selbst neu gesagt wurde (E11)");
  }
});

await step("Messwerte sind eingeklappt und stehen nach dem Coaching", async () => {
  if (await page.locator("details.measured").getAttribute("open") !== null) {
    throw new Error("Messwerte sind aufgeklappt");
  }
  const text = await page.textContent("main");
  if (text.indexOf("Gemessene Werte") < text.indexOf("Nächster Schritt")) {
    throw new Error("Messwerte stehen vor dem Coaching");
  }
});

await step("Coaching-Feedback passt auf 390 und 360 px", async () => {
  await handy(`${sessionUrl}/feedback`, "feedback");
});

await step("Ein zweiter Start liefert das vorhandene Ergebnis statt doppelter Kosten", async () => {
  const res = await page.request.post(`${BASE}/api/sessions/${sessionUrl.split("/train/")[1].split(/[/?]/)[0]}/evaluate`);
  const data = await res.json();
  if (data.status !== "done") throw new Error(`Erwartet done, bekommen: ${JSON.stringify(data)}`);
});

await step("Eine fremde Session wird abgewiesen", async () => {
  const res = await page.request.post(`${BASE}/api/sessions/ses_gibtesnicht/evaluate`);
  if (res.status() !== 404) throw new Error(`Erwartet 404, bekommen ${res.status()}`);
  const turn = await page.request.post(`${BASE}/api/sessions/ses_gibtesnicht/turn`, {
    data: { message: "hallo" },
  });
  if (turn.status() !== 404) throw new Error(`Turn: erwartet 404, bekommen ${turn.status()}`);
});

await step("Ein beendetes Gespräch nimmt keinen Beitrag mehr an", async () => {
  // Sonst haengt jemand Zuege an ein Gespraech, das die Figur schon verlassen
  // hat, und das Transkript erzaehlt etwas, das nie passiert ist (E45).
  const sessionId = sessionUrl.split("/train/")[1].split(/[/?]/)[0];
  const res = await page.request.post(`${BASE}/api/sessions/${sessionId}/turn`, {
    data: { message: "Und noch eine Frage hinterher." },
  });
  if (res.status() !== 409) throw new Error(`Erwartet 409, bekommen ${res.status()}`);
  const text = await res.text();
  if (!/beendet|Höchstlänge/.test(text)) throw new Error(`Unverständliche Meldung: ${text}`);
});

await step("Der Verbrauch wird ausgewiesen", async () => {
  await page.goto(`${BASE}/daten`, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("Verbrauch")) throw new Error("Kein Abschnitt zum Verbrauch");
  if (!/gemessene Modellaufrufe/.test(text)) {
    throw new Error("Kein gemessener Verbrauch, obwohl Gespräch und Bewertung gelaufen sind");
  }
  // Ein Eurobetrag waere eine Zahl, die schneller veraltet als die App.
  if (/\d+[,.]\d+\s*(Euro|EUR|€)/.test(text)) {
    throw new Error("Ein Eurobetrag steht in der App, der veraltet zwangsläufig");
  }
});

await step("Replay und neue Bewertung zählen das Gespräch nicht doppelt", async () => {
  const sessionId = sessionUrl.split("/train/")[1].split(/[/?]/)[0];
  const stand = async () => {
    const daten = await (await page.request.get(`${BASE}/api/export`)).json();
    return daten.progress.map((p) => `${p.skillId}:${p.dataPoints}`).sort().join(" ");
  };

  const vorher = await stand();
  if (!vorher) throw new Error("Kein Fortschritt nach der ersten Bewertung");

  await page.goto(`${sessionUrl}/feedback`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /neu spielen/ }).first().click();
  await page.waitForURL(/replayFrom/);

  // Mit dem Verwerfen der Bewertung muss auch ihr Anteil am Fortschritt weg sein.
  const dazwischen = await stand();
  if (dazwischen !== "") throw new Error(`Verworfene Bewertung zählt noch: ${dazwischen}`);

  // Das Radar stellt das angefangene Replay voran.
  const radarLink = async () => {
    const start = await browser.newPage();
    try {
      await start.goto(BASE, { waitUntil: "networkidle" });
      return await start.locator(".radar-lever a.button").getAttribute("href");
    } finally {
      await start.close();
    }
  };
  if ((await radarLink()) !== `/train/${sessionId}`) throw new Error(`Radar: ${await radarLink()}`);
  await handy(sessionUrl, "replay-neu-sagen");

  const aktuell = async () =>
    (await page.locator('.replay-steps [aria-current="step"]').textContent())?.trim();
  if ((await aktuell()) !== "1 Neu sagen") throw new Error(`Status vorher: ${await aktuell()}`);

  for (const beitrag of BEITRAEGE.slice(0, 3)) await sendeBeitrag(beitrag);
  // Ohne Neuladen: der Status muss nach dem ersten neuen Satz weiterspringen.
  await page.waitForSelector('.replay-steps [aria-current="step"]:has-text("2 Auswerten")', {
    timeout: 10000,
  });
  if ((await radarLink()) !== `/train/${sessionId}/feedback`) {
    throw new Error(`Radar nach neuem Satz: ${await radarLink()}`);
  }
  await page.goto(`${BASE}/train/${sessionId}/feedback`, { waitUntil: "networkidle" });
  await page.click('button:has-text("Gespräch auswerten")');
  await page.waitForSelector(".quote", { timeout: 60000 });

  const nachher = await stand();
  if (nachher !== vorher) throw new Error(`Vorher ${vorher}, nach Replay ${nachher}`);

  if ((await aktuell()) !== "3 Vergleichen") throw new Error(`Status nachher: ${await aktuell()}`);
  const vergleich = await page.locator(".compare").textContent();
  if (!vergleich.includes(BEITRAEGE[0])) throw new Error(`Vergleich unvollständig: ${vergleich}`);
  const beispiel = await page.locator(".alternative").first().textContent();
  if (!/So könntest du es sagen/.test(beispiel)) throw new Error(`Beispielsatz fehlt: ${beispiel}`);
});

await step("Vergleich Vorher und Jetzt passt auf 390 und 360 px", async () => {
  await handy(`${sessionUrl}/feedback`, "replay-vergleich");
});

await step("Zu wenig Daten: das Radar behauptet kein Wachstum", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  const text = await page.locator(".radar-growth").innerText();
  if (!text.includes("Noch keine belastbare Aussage")) throw new Error(text);
});

await step("Radar zeigt Wachstum ohne Zahl und startet die Übung", async () => {
  // Der Fake bewertet immer gleich. Wachstum lässt sich deshalb nur mit direkt
  // eingetragenen Bewertungen prüfen. Das Löschen unten räumt sie mit ab.
  const sql = datenbank();
  try {
    const [skill] = sql.all("select id, name from skills order by id limit 1");
    for (const [i, score] of [3, 3, 8].entries()) {
      const id = `ses_radar_${i}`;
      const at = Date.now() - (3 - i) * 86400000;
      sql.run(
        `insert into user_sessions (id, scenario_id, persona_id, target_skill_ids, started_at, ended_at, ended_by)
          select ?, scenario_id, persona_id, target_skill_ids, ?, ?, 'user' from user_sessions where id = ?`,
        id, at, at, sessionUrl.split("/train/")[1],
      );
      sql.run(
        `insert into evaluations (id, session_id, skill_id, observation, quote, next_step, source, confidence, score, created_at)
          values (?, ?, ?, 'Test', 'Test', 'Test', 'model_judgment', 'low', ?, ?)`,
        `evl_radar_${i}`, id, skill.id, score, Date.now() + i,
      );
    }

    await handy(`${BASE}/`, "start-radar");
    await page.goto(BASE, { waitUntil: "networkidle" });
    // innerText ohne die zugeklappte Datenbasis: nur was wirklich zu sehen ist.
    const karte = await page.locator(".radar-growth").innerText();
    if (!karte.includes(skill.name)) throw new Error(`Gewachsene Fähigkeit fehlt: ${karte}`);
    if (/\d/.test(karte)) throw new Error(`Zahl im sichtbaren Text: ${karte}`);
    await page.locator(".radar-growth summary").click();
    const basis = await page.locator(".radar-growth details").innerText();
    if (!/Basis: 3 bewertete Gespräche/.test(basis)) throw new Error(`Datenbasis: ${basis}`);

    await page.locator(".radar-lever button").click();
    await page.waitForURL("**/train/ses_*", { timeout: 15000 });
  } finally {
    sql.close();
  }
});

await step("Alte Einträge bleiben erreichbar, gelöschter Wortlaut kostet keine Bewertung", async () => {
  const sql = datenbank();
  try {
    // Eine offene Einschätzung, die älter ist als 25 neuere Notizen.
    sql.run(
      `insert into reflections (id, situation, person_role, read_interest_estimate, occurred_at)
        values ('ref_e2e_alt', 'Alte offene Einschätzung', 'Rolle', 5, ?)`,
      Date.now() - 60 * 86400000,
    );
    for (let g = 1; g <= 25; g++) {
      sql.run(
        "insert into reflections (id, situation, person_role, occurred_at) values (?, ?, 'Rolle', ?)",
        `ref_e2e_${g}`, `Notiz ${g}`, Date.now(),
      );
    }
    await page.goto(`${BASE}/reflect`, { waitUntil: "networkidle" });
    if (!(await page.getByText("Einschätzung nachtragen (1)").isVisible())) {
      throw new Error("Offene Einschätzung ist verschwunden");
    }

    // Mehr als drei Gespräche: die älteren stehen eingeklappt darunter.
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.getByText(/Ältere Gespräche/).click();
    const id = sessionUrl.split("/train/")[1];
    if (!(await page.locator(`a[href="/train/ses_radar_0/feedback"]`).isVisible())) {
      throw new Error("Älteres Gespräch nicht erreichbar");
    }

    sql.run("delete from session_turns where session_id = ?", id);
    await page.goto(`${sessionUrl}/feedback`, { waitUntil: "networkidle" });
    if (!(await page.getByText("Der Wortlaut wurde nach der Aufbewahrungsfrist gelöscht").isVisible())) {
      throw new Error("Kein Hinweis auf den gelöschten Wortlaut");
    }
    if (await page.getByRole("button", { name: /neu spielen/ }).count()) {
      throw new Error("Replay angeboten, das nur die Bewertung löschen würde");
    }
    if (!(await page.locator(".quote").count())) throw new Error("Bewertung ist weg");
  } finally {
    sql.close();
  }
});

await step("Zwei Geräte gleichzeitig: ein Beitrag, eine Auswertung, kein Satz verloren", async () => {
  const sql = datenbank();
  const handy = await browser.newPage();
  const rechner = await browser.newPage();
  try {
    await handy.goto(`${BASE}/train`, { waitUntil: "networkidle" });
    await handy.locator('form:has(input[value="sc_kaffeeschlange"]) button').first().click();
    await handy.waitForURL("**/train/ses_*");
    const id = handy.url().split("/train/")[1];
    const api = `${BASE}/api/sessions/${id}`;
    await rechner.goto(handy.url(), { waitUntil: "networkidle" });

    const antworten = await Promise.all(
      ["Vom Handy.", "Vom Rechner.", "Vom Tablet."].map((message) =>
        fetch(`${api}/turn`, { method: "POST", body: JSON.stringify({ message, turnIndex: 0 }) }).then(
          async (r) => (await r.text(), r.status),
        ),
      ),
    );
    if (antworten.filter((s) => s === 200).length !== 1) throw new Error(antworten.join(", "));

    // Die zweite Seite weiß davon nichts und schreibt weiter.
    await rechner.fill("#beitrag", "Mein eigener Satz.");
    await rechner.getByRole("button", { name: "Senden" }).click();
    await rechner.locator(".bubble.persona").first().waitFor();
    await rechner.locator("#beitrag:enabled").waitFor();
    // Das Feld steht schon im HTML, den gemerkten Satz setzt erst React ein.
    await rechner
      .waitForFunction(() => document.querySelector("#beitrag")?.value === "Mein eigener Satz.", null, {
        timeout: 5000,
      })
      .catch(() => {
        throw new Error("Satz verloren");
      });
    await rechner.getByRole("button", { name: "Senden" }).click();
    await rechner.locator(".bubble.persona").nth(1).waitFor();
    await rechner.locator("#beitrag:enabled").waitFor();

    await Promise.all([1, 2, 3].map(() => fetch(`${api}/evaluate`, { method: "POST" })));
    const [{ n }] = sql.all("select count(*) n from evaluation_jobs where session_id = ?", id);
    if (n !== 1) throw new Error(`${n} Auswertungen gestartet`);
  } finally {
    sql.close();
    await handy.close();
    await rechner.close();
  }
});

/** Neues Gespräch in einem eigenen Fenster. */
async function neuesGespraech(p) {
  await p.goto(`${BASE}/train`, { waitUntil: "networkidle" });
  await p.locator('form:has(input[value="sc_kaffeeschlange"]) button').first().click();
  await p.waitForURL("**/train/ses_*");
  await p.locator("#beitrag:enabled").waitFor();
}

/** Ein Beitrag an der Seite vorbei, wie von einem anderen Gerät. */
const vonAnderswo = async (p, message) =>
  (await fetch(`${BASE}/api/sessions/${new URL(p.url()).pathname.split("/")[2]}/turn`, {
    method: "POST",
    body: JSON.stringify({ message }),
  })).text();

await step("Zurück und Vor zeigen den heutigen Stand, nicht den gemerkten", async () => {
  const p = await browser.newPage();
  // Die App lädt nach dem Blättern selbst neu, je nach Moment aber auch nicht.
  // Gewartet wird deshalb nur auf das, was der Nutzer am Ende sieht.
  const blaettern = async (richtung, pfad, auswahl, anzahl) => {
    // Läuft gerade ein Neuladen, reißt der Aufruf ab. Dann noch einmal.
    while (!(await p.evaluate((r) => setTimeout(() => history[r]()), richtung).then(() => true, () => false)));
    await p
      .waitForFunction(
        ([ziel, was, wieviele]) =>
          new RegExp(ziel).test(location.pathname) &&
          document.querySelector("main") &&
          document.querySelectorAll(was).length === wieviele,
        [pfad, auswahl, anzahl],
        { timeout: 10000 },
      )
      .catch(() => {
        throw new Error(`Nach ${richtung} nicht ${anzahl} mal ${auswahl} auf ${p.url()}`);
      });
  };
  try {
    await neuesGespraech(p);
    const url = p.url();
    await vonAnderswo(p, "Voll hier heute.");
    await vonAnderswo(p, "Was machen Sie beruflich?");
    // Ohne Pause dazwischen, auch mitten in das Neuladen hinein.
    await blaettern("back", "/train$", ".bubble", 0);
    await blaettern("forward", "/train/ses_", ".bubble", 4);

    await p.goto(`${url}/feedback`, { waitUntil: "networkidle" });
    await p.getByRole("button", { name: "Gespräch auswerten" }).click();
    await p.locator(".quote").first().waitFor();
    await p.waitForLoadState("networkidle");
    await p.getByRole("button", { name: "neu spielen" }).first().click();
    await p.waitForURL("**/train/ses_*?replayFrom=*");
    await p.getByText("1 Neu sagen").waitFor();
    // Die ersetzte Bewertung darf nicht mehr dastehen.
    await blaettern("back", "/feedback$", ".quote", 0);
  } finally {
    await p.close();
  }
});

await step("Safari: Die eingefrorene Seite aus dem Speicher lädt den heutigen Stand", async () => {
  // Chromium friert Seiten mit no-store nicht ein. In echtem WebKit lief es genau
  // so ab: Seite wieder da, kein popstate, aber pageshow mit persisted (E86).
  const p = await browser.newPage();
  try {
    await neuesGespraech(p);
    await vonAnderswo(p, "Voll hier heute.");
    const zeige = (persisted) =>
      p.evaluate((x) => {
        setTimeout(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: x })));
      }, persisted);
    await p.fill("#beitrag", "Halber Satz");
    await zeige(true);
    await p.locator(".bubble.persona").waitFor({ timeout: 8000 });
    await p.locator("#beitrag:enabled").waitFor();
    if ((await p.locator(".bubble").count()) !== 2) throw new Error("Nicht der heutige Stand");
  } finally {
    await p.close();
  }
});

await step("Neu geladen mitten im Senden: der Satz ist genau einmal da", async () => {
  // Das Handy verwirft Seiten im Hintergrund und lädt sie beim Zurückkommen neu.
  await Promise.all(
    [0, 20, 60, 150, 400].map(async (ms) => {
      const p = await browser.newPage();
      try {
        await neuesGespraech(p);
        await p.fill("#beitrag", "Voll hier heute.");
        await p.getByRole("button", { name: "Senden" }).click();
        await p.waitForTimeout(ms);
        await p.reload();
        // Entweder angekommen und beantwortet, oder wieder im Feld.
        await p
          .waitForFunction(
            () => {
              const feld = document.querySelector("#beitrag:enabled");
              const eigene = document.querySelectorAll(".bubble.user").length;
              const figur = document.querySelectorAll(".bubble.persona:not([aria-hidden])").length;
              if (!feld) return false;
              return feld.value ? eigene + figur === 0 : eigene === 1 && figur === 1;
            },
            null,
            { timeout: 12000 },
          )
          .catch(async () => {
            throw new Error(`Nach ${ms} ms: ${await p.locator(".bubble").count()} Beiträge, Feld "${await p.inputValue("#beitrag")}"`);
          });
      } finally {
        await p.close();
      }
    }),
  );
});

await step("Mikrofon abgelehnt oder nicht da: die App schaltet auf Tippen um", async () => {
  const p = await browser.newPage();
  await p.addInitScript(() => {
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() {
        if (window.grund === "wirft") throw new DOMException("Kein Dienst", "UnknownError");
        // Ohne `end`, so macht es WebKit bei verbotenem Mikrofon.
        setTimeout(() => this.onerror?.({ error: window.grund }), 10);
      }
      stop() {}
      abort() {}
    };
  });
  try {
    await neuesGespraech(p);
    const versuch = async (grund, meldung) => {
      await p.evaluate((g) => (window.grund = g), grund);
      await p.getByLabel("Sprechen statt tippen").check();
      await p.getByRole("button", { name: "Sprechen", exact: true }).click();
      await p.getByRole("alert").filter({ hasText: meldung }).waitFor({ timeout: 3000 });
    };
    for (const [grund, meldung] of [
      ["not-allowed", "Mikrofon wurde abgelehnt"],
      ["service-not-allowed", "erlaubt die Spracherkennung hier nicht"],
      ["audio-capture", "kein Mikrofon gefunden"],
    ]) {
      await versuch(grund, meldung);
      if (await p.getByLabel("Sprechen statt tippen").isChecked()) throw new Error(`${grund}: Sprechen noch an`);
      if (!(await p.locator("#beitrag").isEditable())) throw new Error(`${grund}: Feld gesperrt`);
    }
    // Hier kann ein zweiter Versuch helfen, der Knopf muss dafür wieder frei sein.
    await versuch("wirft", "Spracherkennung ist ausgefallen");
    await p.getByRole("button", { name: "Sprechen", exact: true }).waitFor({ timeout: 2000 });

    await p.getByLabel("Sprechen statt tippen").uncheck();
    await p.fill("#beitrag", "Dann eben getippt.");
    await p.getByRole("button", { name: "Senden" }).click();
    await p.locator(".bubble.persona:not([aria-hidden])").waitFor();
  } finally {
    await p.close();
  }
});

await step("iPhone: Vorlesen wird mit dem Tipp auf den Schalter freigegeben", async () => {
  // So macht es WebKit auf dem iPhone: Bis einmal direkt nach einem Tipp
  // gesprochen wurde, bleibt jeder Aufruf ohne Fehler stumm.
  const p = await browser.newPage();
  await p.addInitScript(() => {
    window.gesprochen = [];
    let frei = false;
    const stimme = {
      speaking: false,
      pending: false,
      getVoices: () => [{ lang: "de-DE", localService: true, name: "Anna" }],
      cancel() {},
      speak(u) {
        if (window.tippt) frei = true;
        if (frei) window.gesprochen.push(u.text);
      },
    };
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    Object.defineProperty(window, "speechSynthesis", { value: stimme });
    addEventListener("click", () => { window.tippt = true; setTimeout(() => (window.tippt = false)); }, true);
  });
  try {
    await neuesGespraech(p);
    await p.getByLabel("Die Figur vorlesen lassen").check();
    await p.fill("#beitrag", "Voll hier heute.");
    await p.getByRole("button", { name: "Senden" }).click();
    await p.locator(".bubble.persona:not([aria-hidden])").waitFor();
    await p.locator("#beitrag:enabled").waitFor();
    const gesprochen = await p.evaluate(() => window.gesprochen);
    if (gesprochen.length !== 2) throw new Error(`Gesprochen: ${JSON.stringify(gesprochen)}`);
  } finally {
    await p.close();
  }
});

await step("Was nicht bewertet wird, steht im Feedback und bekommt keinen Befund", async () => {
  const p = await browser.newPage();
  try {
    await p.goto(`${BASE}/train`, { waitUntil: "networkidle" });
    await p.locator('form:has(input[value="sc_gruppe_dazustossen"]) button').first().click();
    await p.waitForURL("**/train/ses_*");
    const url = p.url();
    const api = `${BASE}/api/sessions/${url.split("/train/")[1]}`;
    for (const message of ["Guten Abend, darf ich kurz zuhören?", "Wie sind Sie darauf gekommen?"]) {
      await (await fetch(`${api}/turn`, { method: "POST", body: JSON.stringify({ message }) })).text();
    }
    await p.goto(`${url}/feedback`, { waitUntil: "networkidle" });
    await p.getByRole("button", { name: "Gespräch auswerten" }).click();
    await p.locator(".quote").first().waitFor();
    const befunde = await p.locator(".card:has(.quote) h3").allTextContents();
    if (befunde.join() !== "Einstieg") throw new Error(`Befunde zu: ${befunde.join(", ")}`);
    const text = await p.getByText("Geübt, aber nicht bewertet").innerText();
    if (!/Ambiguitätstoleranz/.test(text) || !/Rahmen lesen/.test(text)) throw new Error(text);
  } finally {
    await p.close();
  }
});

await step("Die Antwort bleibt im Bild, auch quer oder über der Tastatur", async () => {
  for (const viewport of [{ width: 360, height: 380 }, { width: 800, height: 360 }]) {
    const p = await browser.newPage({ viewport });
    try {
      await p.goto(`${BASE}/train`, { waitUntil: "networkidle" });
      await p.locator('form:has(input[value="sc_kaffeeschlange"]) button').first().click();
      await p.waitForURL("**/train/ses_*");
      for (const [i, text] of ["Voll hier heute.", "Was machen Sie beruflich?"].entries()) {
        await p.locator("#beitrag:enabled").waitFor();
        await p.fill("#beitrag", text);
        await p.getByRole("button", { name: "Senden" }).click();
        await p.locator(".bubble.persona").nth(i).waitFor();
      }
      await p.locator("#beitrag:enabled").waitFor();
      // Das Rollen ist weich und braucht einen Moment.
      await p
        .waitForFunction(
          () => {
            const { top } = [...document.querySelectorAll(".bubble")].at(-1).getBoundingClientRect();
            return top >= 0 && top < innerHeight / 2;
          },
          null,
          { timeout: 5000 },
        )
        .catch(() => {
          throw new Error(`Antwort nicht im Bild bei ${viewport.width}x${viewport.height}`);
        });
      // Beim Antippen rollt der Browser das Feld ins Bild. Senden muss dann
      // darunter mit hineinpassen, sonst verdeckt es die Tastatur.
      const hoehe = await p.evaluate(() => {
        const senden = [...document.querySelectorAll("button")].find((b) => b.innerText === "Senden");
        return senden.getBoundingClientRect().bottom - document.querySelector("#beitrag").getBoundingClientRect().top;
      });
      if (hoehe > viewport.height * 0.6) throw new Error(`Feld bis Senden: ${hoehe} px bei ${viewport.width}x${viewport.height}`);
    } finally {
      await p.close();
    }
  }
});

await step("Vorlesen: Zuhören zählt nicht als Antwortzeit, das Mikrofon hört die Figur nicht mit", async () => {
  const p = await browser.newPage();
  await p.addInitScript(() => {
    let ende;
    const stimme = {
      speaking: false,
      pending: false,
      getVoices: () => [
        { lang: "de-DE", localService: false, name: "online" },
        { lang: "de-DE", localService: true, name: "gerät" },
      ],
      cancel() {
        if (stimme.speaking) sessionStorage.setItem("verstummt", location.pathname);
        clearTimeout(ende);
        stimme.speaking = false;
      },
      speak(u) { window.gelesenMit = u?.voice?.name; stimme.speaking = true; ende = setTimeout(() => (stimme.speaking = false), window.dauer); },
    };
    window.dauer = 3500;
    window.SpeechSynthesisUtterance = class {};
    Object.defineProperty(window, "speechSynthesis", { value: stimme });
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() { window.figurSprachMit = stimme.speaking; }
      stop() { this.onend?.(); }
      abort() {}
    };
  });
  try {
    await p.goto(`${BASE}/train`, { waitUntil: "networkidle" });
    await p.locator('form:has(input[value="sc_kaffeeschlange"]) button').first().click();
    await p.waitForURL("**/train/ses_*");
    await p.getByLabel("Die Figur vorlesen lassen").check();
    const sende = async (text) => {
      await p.fill("#beitrag", text);
      await p.getByRole("button", { name: "Senden" }).click();
      await p.locator("#beitrag:enabled").waitFor();
    };
    await sende("Voll hier heute.");
    await p.waitForTimeout(2500);
    const stimme = await p.evaluate(() => window.gelesenMit);
    if (stimme !== "gerät") throw new Error(`Vorgelesen mit: ${stimme}`);
    const waehrend = await p.locator(".timer").innerText();
    if (waehrend !== "Figur spricht …") throw new Error(`Während des Vorlesens: ${waehrend}`);
    await p.waitForTimeout(2500);
    const danach = await p.locator(".timer").innerText();
    if (!/^[0-2]s /.test(danach)) throw new Error(`Danach: ${danach}`);

    await p.evaluate(() => (window.dauer = 30000));
    await sende("Was machen Sie beruflich?");
    await p.getByLabel("Sprechen statt tippen").check();
    await p.getByRole("button", { name: "Sprechen", exact: true }).click();
    if (await p.evaluate(() => window.figurSprachMit !== false)) {
      throw new Error("Das Mikrofon läuft, während die Figur noch vorgelesen wird");
    }

    // Und beim Verlassen über einen Link verstummt sie.
    await p.evaluate(() => {
      sessionStorage.removeItem("verstummt");
      window.speechSynthesis.speak();
    });
    await p.getByRole("link", { name: "Beenden" }).click();
    await p.waitForURL("**/feedback");
    if (!(await p.evaluate(() => sessionStorage.getItem("verstummt")))) {
      throw new Error("Die Figur redet auf der Feedbackseite weiter");
    }
  } finally {
    await p.close();
  }
});

await step("Anmeldung läuft während der Auswertung ab: neu laden statt endlos zählen", async () => {
  const kontext = await browser.newContext({ reducedMotion: "reduce" });
  await kontext.addInitScript(() => {
    window.gerollt = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (optionen) {
      window.gerollt.push(optionen?.behavior);
      return original.call(this, optionen);
    };
  });
  const p = await kontext.newPage();
  try {
    await p.goto(`${BASE}/train`, { waitUntil: "networkidle" });
    await p.locator('form:has(input[value="sc_kaffeeschlange"]) button').first().click();
    await p.waitForURL("**/train/ses_*");
    for (const text of ["Voll hier heute.", "Was machen Sie beruflich?"]) {
      await p.fill("#beitrag", text);
      await p.getByRole("button", { name: "Senden" }).click();
      await p.locator("#beitrag:enabled").waitFor();
    }
    if (await p.evaluate(() => window.gerollt.includes("smooth"))) {
      throw new Error("Weiches Rollen trotz reduzierter Bewegung");
    }

    await p.route("**/evaluate", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 202, json: { status: "running" } })
        : route.fulfill({ status: 401, body: "Der Zugang ist abgelaufen." }),
    );
    await p.goto(`${p.url()}/feedback`, { waitUntil: "networkidle" });
    const geladen = p.waitForEvent("load", { timeout: 8000 });
    await p.getByRole("button", { name: "Gespräch auswerten" }).click();
    await p.getByText("Wird ausgewertet").waitFor();
    await geladen;
  } finally {
    await kontext.close();
  }
});

await step("Mehrere Auswertungen gleichzeitig: jedes Gespräch zählt genau einmal", async () => {
  const sql = datenbank();
  try {
    const p = await browser.newPage();
    const ids = [];
    for (let i = 0; i < 6; i++) {
      await p.goto(`${BASE}/train`, { waitUntil: "networkidle" });
      await p.locator('form:has(input[value="sc_kaffeeschlange"]) button').first().click();
      await p.waitForURL("**/train/ses_*");
      ids.push(p.url().split("/train/")[1]);
    }
    await p.close();
    await Promise.all(
      ids.map(async (id) => {
        for (const message of ["Guten Tag, voll hier.", "Was machen Sie beruflich?"]) {
          const res = await fetch(`${BASE}/api/sessions/${id}/turn`, {
            method: "POST",
            body: JSON.stringify({ message }),
          });
          await res.text();
        }
      }),
    );
    await Promise.all(ids.map((id) => fetch(`${BASE}/api/sessions/${id}/evaluate`, { method: "POST" })));
    for (let i = 0; i < 40; i++) {
      const [{ n }] = sql.all("select count(*) n from evaluation_jobs where status = 'running'");
      if (n === 0) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    const soll = sql
      .all("select skill_id, count(distinct session_id) n from evaluations where score is not null group by 1")
      .map((z) => `${z.skill_id}:${z.n}`)
      .sort();
    const daten = await (await page.request.get(`${BASE}/api/export`)).json();
    const ist = daten.progress.map((f) => `${f.skillId}:${f.dataPoints}`).sort();
    if (!soll.length || JSON.stringify(soll) !== JSON.stringify(ist)) {
      throw new Error(`Soll ${JSON.stringify(soll)}, ist ${JSON.stringify(ist)}`);
    }
  } finally {
    sql.close();
  }
});

await step("Datenbank lehnt ab: Text bleibt, kein verdeckter Zustand im Browser", async () => {
  const sql = datenbank();
  const p = await browser.newPage();
  const aufraeumen = () => sql.run("drop trigger if exists test_ablehnen");
  try {
    await p.goto(`${BASE}/train`, { waitUntil: "networkidle" });
    await p.locator('form:has(input[value="sc_kaffeeschlange"]) button').first().click();
    await p.waitForURL("**/train/ses_*");
    await p.waitForLoadState("networkidle");
    const id = p.url().split("/train/")[1];
    // Nur die Antwort der Figur in genau diesem Gespräch wird abgelehnt.
    aufraeumen();
    sql.run(`create trigger test_ablehnen before insert on session_turns
      when new.session_id = '${id}' and new.speaker = 'persona'
      begin select raise(abort, 'Test'); end`);
    await p.fill("#beitrag", "Guten Tag.");
    await p.getByRole("button", { name: "Senden" }).click();
    await p.getByText("Die Datenbank hat nicht mitgespielt").waitFor({ timeout: 10000 });
    if (/Failed query|params|patience/.test(await p.content())) throw new Error("Interna im Browser");
    if ((await p.inputValue("#beitrag")) !== "Guten Tag.") throw new Error("Text verloren");

    aufraeumen();
    await p.getByRole("button", { name: "Senden" }).click();
    await p.locator(".bubble.persona").waitFor({ timeout: 10000 });
  } finally {
    aufraeumen();
    sql.close();
    await p.close();
  }
});

await step("Nach einer Störung lädt „Noch einmal versuchen“ die Seite wirklich neu", async () => {
  const sql = datenbank();
  const p = await browser.newPage();
  try {
    sql.run("alter table missions rename to missions_gestoert");
    try {
      await p.goto(`${BASE}/missions`, { waitUntil: "networkidle" });
      await p.getByText("Das hat nicht geklappt").waitFor({ timeout: 10000 });
    } finally {
      sql.run("alter table missions_gestoert rename to missions");
    }
    await p.getByRole("button", { name: "Noch einmal versuchen" }).click();
    await p.getByRole("heading", { name: "Neue Mission" }).waitFor({ timeout: 10000 });
  } finally {
    sql.close();
    await p.close();
  }
});

await step("Mehr als 100 Gespräche: Export, Fristlauf und Löschen gehen weiter", async () => {
  // D1 nimmt höchstens 100 Werte je Abfrage an. Eine Liste von Kennungen
  // scheiterte erst nach Monaten, und zwar beim Export und beim Löschen.
  const sql = datenbank();
  try {
    const alt = Date.now() - 120 * 86400000;
    sql.run("begin");
    for (let i = 0; i < 130; i++) {
      const id = `ses_viele_${i}`;
      sql.run(
        `insert into user_sessions (id, scenario_id, persona_id, target_skill_ids, started_at)
          select ?, scenario_id, persona_id, target_skill_ids, ? from user_sessions where id = ?`,
        id, alt, sessionUrl.split("/train/")[1],
      );
      sql.run(
        `insert into session_turns (id, session_id, turn_index, speaker, content, created_at)
          values (?, ?, 0, 'user', 'Ein Satz.', ?)`,
        `trn_viele_${i}`, id, alt,
      );
      sql.run(
        `insert into missions (id, "trigger", location, action, created_at) values (?, 'Wenn', 'Ort', 'Tun', ?)`,
        `mis_viele_${i}`, alt,
      );
      sql.run("insert into mission_calibrations (id, mission_id) values (?, ?)", `cal_viele_${i}`, `mis_viele_${i}`);
    }
    sql.run("commit");

    const daten = await (await page.request.get(`${BASE}/api/export`)).json();
    const viele = (liste) => liste.filter((z) => z.id.includes("_viele_")).length;
    for (const key of ["sessions", "turns", "missions", "calibrations"]) {
      if (viele(daten[key]) !== 130) throw new Error(`Export ${key}: ${viele(daten[key])}`);
    }
    for (const seite of ["/", "/train", "/daten"]) {
      const res = await page.request.get(BASE + seite);
      if (!res.ok()) throw new Error(`${seite}: ${res.status()}`);
    }

    // Derselbe Lauf, den der Zeitplan bei Cloudflare täglich auslöst.
    const lauf = await page.request.get(`${BASE}/cdn-cgi/handler/scheduled`);
    if (!lauf.ok()) throw new Error(`Zeitplan: ${lauf.status()}`);
    const [{ n }] = sql.all("select count(*) n from session_turns where id like 'trn_viele_%'");
    if (n !== 0) throw new Error(`${n} abgelaufene Beiträge sind noch da`);
    const [{ zu }] = sql.all(
      "select count(*) zu from user_sessions where id like 'ses_viele_%' and ended_by = 'timeout'",
    );
    if (zu !== 130) throw new Error(`Nur ${zu} Gespräche geschlossen`);
  } finally {
    sql.close();
  }
});

await step("Raeumt die eigenen Testdaten wieder ab", async () => {
  // Sonst sieht der naechste Testlauf einen bewerteten Fortschritt und die
  // Pruefung "noch keine Datenbasis" schlaegt aus dem falschen Grund fehl.
  await page.goto(`${BASE}/daten`, { waitUntil: "networkidle" });
  await page.fill("#confirm", "LOESCHEN");
  await page.click('button:has-text("Alle eigenen Daten löschen")');
  await page.waitForTimeout(1500);

  const daten = await (await page.request.get(`${BASE}/api/export`)).json();
  for (const key of ["sessions", "turns", "evaluations", "evaluationJobs", "missions", "calibrations", "reflections", "progress"]) {
    if (daten[key].length !== 0) throw new Error(`${key} nicht geleert: ${daten[key].length}`);
  }
});

await step("Keine Fehler im Browser gemeldet", async () => {
  // Fängt auch Ladefehler von React (418), die man der Seite nicht ansieht.
  if (browserfehler.length) throw new Error([...new Set(browserfehler)].join("; "));
});

await browser.close();

console.log(results.join("\n"));
console.log(`\n${results.length - failures} von ${results.length} bestanden.`);
process.exit(failures > 0 ? 1 : 0);
