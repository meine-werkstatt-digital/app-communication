/**
 * Das Training von der ersten Antwort bis zum Feedback, im echten Browser.
 *
 *   npm start            (in .dev.vars: AI_PROVIDER=fake)
 *   npm run e2e:gespraech
 *
 * Geprüft wird vor allem:
 *
 *   - das Training ruft nie eine KI auf, nur eine abgeschickte Rückfrage (E89, E90)
 *   - jede Wahl wirkt sofort und geht nicht verloren
 *   - jedes Gespräch der Wissensbasis lässt sich zu Ende spielen
 *   - jeder Beleg steht wörtlich im Transkript, im Feedbacktext steht keine Zahl
 *
 * Ob ein echtes Modell gut auf Rückfragen antwortet, sagt dieser Test nicht. Das
 * bleibt npm run smoke.
 */
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { datenbank } from "./datenbank.mjs";
import { pruefeAufHandy } from "./mobil.mjs";
import {
  bisZumEnde, ganzerWeg, schicke, schritte, sessionId, starte, waehle, weiter, zumFeedback,
} from "./training.mjs";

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

const exportiert = async () => (await page.request.get(`${BASE}/api/export`)).json();
const gleich = (ist, soll, was) => {
  if (ist !== soll) throw new Error(`${was}: erwartet ${soll}, bekommen ${ist}`);
};
/** Führt etwas in einem eigenen Fenster aus und schließt es danach. */
async function imFenster(work, optionen) {
  const p = await browser.newPage(optionen);
  try {
    return await work(p);
  } finally {
    await p.close();
  }
}

let sessionUrl = null;
let id = null;
let gespielt = [];
/** Alles, was die Seite beim Training an den Server schickt. */
const anfragen = [];
page.on("request", (r) => r.method() === "POST" && anfragen.push(new URL(r.url()).pathname));

await step("Gespräch starten: Antworten zur Auswahl statt eines Eingabefelds", async () => {
  id = await starte(page, BASE);
  sessionUrl = page.url();
  const anzahl = await page.locator("button.antwort").count();
  if (anzahl < 3 || anzahl > 4) throw new Error(`${anzahl} Antworten`);
  if (await page.locator("#beitrag").count()) throw new Error("Es gibt noch ein Eingabefeld");
});

await step("Unbrauchbares wird abgewiesen und nicht gespeichert", async () => {
  const [erste] = ganzerWeg(schritte(id));
  const post = async (weg, wohin = id) => (await schicke(BASE, wohin, weg)).status;
  gleich(await post(undefined), 400, "Ohne Weg");
  gleich(await post("a1"), 400, "Kein Feld");
  gleich(await post(["gibtesnicht"]), 400, "Unbekannte Antwort");
  gleich(await post([erste, erste]), 400, "Zweimal dieselbe Antwort");
  gleich(await post(Array(51).fill(erste)), 400, "Viel zu lang");
  gleich(await post([erste], "ses_gibtesnicht"), 404, "Fremdes Gespräch");
  gleich((await exportiert()).turns.length, 0, "Gespeicherte Beiträge");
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

await step("Eine Wahl wirkt sofort: Reaktion, Begründung, die anderen Antworten", async () => {
  await handy(sessionUrl, "antworten");
  const option = await waehle(page, "strong");
  gespielt = [option];
  // Mit Tastatur oder Vorleseprogramm geht es an der neuen Stelle weiter.
  gleich(await page.evaluate(() => document.activeElement?.textContent), "Das wirkt", "Fokus");
  const karte = await page.locator(".wirkung").innerText();
  for (const teil of ["Das wirkt", option.why, "Fürs echte Gespräch:"]) {
    if (!karte.includes(teil)) throw new Error(`Fehlt: ${teil}`);
  }
  if (!(await page.locator(".bubble.persona").last().innerText()).includes(option.reply)) {
    throw new Error("Die Figur reagiert nicht");
  }
  await page.getByText("Warum die anderen Antworten anders wirken").click();
  if ((await page.locator(".andere:visible").count()) < 2) throw new Error("Andere Antworten fehlen");
});

await step("Neu geladen: das Gespräch geht an derselben Stelle weiter", async () => {
  await page.waitForTimeout(500);
  await page.reload({ waitUntil: "networkidle" });
  gleich(await page.locator(".bubble.user").count(), 1, "Eigene Antworten");
  await page.locator("button.antwort").first().waitFor();
  await handy(sessionUrl, "gespraech");
});

await step("Das ganze Training läuft ohne einen einzigen KI-Aufruf", async () => {
  gespielt.push(await waehle(page, "ok", "weak"));
  await weiter(page);
  gespielt.push(...(await bisZumEnde(page, "strong")));
  await page.getByText("Damit ist das Gespräch zu Ende.").waitFor();
  await page.getByRole("link", { name: "Feedback ansehen" }).waitFor();
  const fremde = anfragen.filter((a) => !/\/weg$|^\/train$/.test(a));
  if (fremde.length) throw new Error(`Weitere Anfragen: ${fremde.join(", ")}`);
  const sql = datenbank();
  try {
    gleich(sql.all("select coalesce(sum(anzahl), 0) n from ki_anfragen")[0].n, 0, "KI-Anfragen");
    gleich(sql.all("select count(*) n from rueckfragen")[0].n, 0, "Rückfragen");
  } finally {
    sql.close();
  }
  await handy(sessionUrl, "ende");
});

await step("Das Transkript stimmt Wort für Wort mit dem Gespielten überein", async () => {
  const turns = (await exportiert()).turns.filter((t) => t.sessionId === id);
  const eigene = turns.filter((t) => t.speaker === "user");
  gleich(eigene.map((t) => t.content).join("|"), gespielt.map((o) => o.text).join("|"), "Eigene Antworten");
  for (const o of gespielt) {
    if (!turns.some((t) => t.speaker === "persona" && t.content === o.reply)) throw new Error(`Fehlt: ${o.reply}`);
  }
});

await step("Derselbe Stand noch einmal ändert nichts, ein anderer wird abgelehnt", async () => {
  const weg = gespielt.map((o) => o.id);
  const vorher = await exportiert();
  gleich((await schicke(BASE, id, weg)).status, 204, "Noch einmal");
  gleich((await schicke(BASE, id, weg.slice(0, 1))).status, 204, "Älterer Stand");
  const steps = schritte(id);
  const anders = ganzerWeg(steps, (o) => o.find((x) => x.effect === "weak") ?? o[0]);
  gleich((await schicke(BASE, id, anders)).status, 412, "Anderer Weg");
  const nachher = await exportiert();
  gleich(nachher.turns.length, vorher.turns.length, "Beiträge");
  gleich(nachher.evaluations.length, vorher.evaluations.length, "Befunde");
});

await step("Das Feedback ist sofort da, jeder Beleg steht wörtlich im Transkript", async () => {
  await zumFeedback(page);
  const eigene = gespielt.map((o) => o.text);
  const belege = await page.locator(".quote").allTextContents();
  if (belege.length === 0) throw new Error("Keine Befunde");
  for (const roh of belege) {
    const beleg = roh.replace(/^„|“$/g, "").trim();
    if (!eigene.includes(beleg)) throw new Error(`Beleg steht nicht im Transkript: ${beleg}`);
  }
});

await step("Im sichtbaren Feedbacktext steht keine Bewertungszahl", async () => {
  // Regel 2 aus CLAUDE.md. innerText lässt Zugeklapptes weg.
  for (const text of await page.locator(".card:has(.quote)").allInnerTexts()) {
    if (/\d+([.,]\d+)?\s*(von\s*10|Punkte|\/\s*10)/.test(text)) throw new Error(text);
  }
  if (!(await page.locator("details.scores").count())) throw new Error("Der Zahlenwert ist nicht eingeklappt hinterlegt");
  if (await page.locator("details.scores[open]").count()) throw new Error("Der Zahlenwert ist aufgeklappt");
});

await step("Feedback passt auf 390 und 360 px", async () => {
  await handy(`${sessionUrl}/feedback`, "feedback");
});

await step("Zu wenig Daten: das Radar behauptet kein Wachstum", async () => {
  await page.goto(BASE, { waitUntil: "networkidle" });
  const text = await page.locator(".radar-growth").innerText();
  if (!text.includes("Noch keine belastbare Aussage")) throw new Error(text);
});

await step("Tag geschafft, Ergebnis einer Mission offen: die Startseite widerspricht sich nicht", async () => {
  const sql = datenbank();
  const hinweis = page.getByText("Ein fehlendes Ergebnis trägst du nach");
  try {
    sql.run(
      "insert into missions (id, trigger, location, action, created_at) values ('mis_e2e_tag', 'x', 'y', 'z', ?)",
      Date.now(),
    );
    sql.run("insert into mission_calibrations (id, mission_id) values ('cal_e2e_tag', 'mis_e2e_tag')");
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.getByText("Für heute ist alles geschafft.").waitFor({ timeout: 3000 });
    await hinweis.waitFor({ timeout: 3000 });
    sql.run("update mission_calibrations set resolved_at = ? where id = 'cal_e2e_tag'", Date.now());
    await page.reload({ waitUntil: "networkidle" });
    await page.getByText("Für heute ist alles geschafft.").waitFor({ timeout: 3000 });
    if (await hinweis.count()) throw new Error("Hinweis bleibt, obwohl das Ergebnis da ist");
  } finally {
    sql.run("delete from mission_calibrations where id = 'cal_e2e_tag'");
    sql.run("delete from missions where id = 'mis_e2e_tag'");
    sql.close();
  }
});

await step("Rückfrage an die KI: nur nach einem Tipp, Antwort steht an der Stelle und im Feedback", async () => {
  await imFenster(async (p) => {
    const andere = await starte(p, BASE);
    await p.getByText("Rückfrage an die KI").click();
    await p.getByRole("button", { name: "Was könnte ich hier sagen?" }).click();
    await p.locator(".ki-antwort").waitFor();

    // Unbrauchbares wird abgelehnt, bevor es die KI erreicht. Der Text bleibt stehen.
    for (const [text, meldung] of [
      ["", /Frage/],
      ["Wie rede ich mit Herrn Müller?", /Name|Rolle/],
      ["x".repeat(301), /Zeichen/],
    ]) {
      await p.fill("#frage", text);
      await p.getByRole("button", { name: "Frage stellen" }).click();
      await p.getByRole("alert").filter({ hasText: meldung }).waitFor({ timeout: 3000 });
      gleich(await p.inputValue("#frage"), text, "Text im Feld");
    }

    // Ohne Netz geht nichts verloren, auch nicht beim Neuladen.
    await p.fill("#frage", "Klingt das nicht zu forsch?");
    await p.context().setOffline(true);
    await p.getByRole("button", { name: "Frage stellen" }).click();
    await p.getByRole("alert").filter({ hasText: "Keine Verbindung" }).waitFor();
    await p.context().setOffline(false);
    await p.reload({ waitUntil: "networkidle" });
    gleich(await p.inputValue("#frage"), "Klingt das nicht zu forsch?", "Entwurf");
    gleich(await p.locator(".ki-antwort").count(), 1, "Antwort nach dem Neuladen");
    await p.getByRole("button", { name: "Frage stellen" }).click();
    await p.locator(".ki-antwort").nth(1).waitFor();
    gleich(await p.inputValue("#frage"), "", "Feld nach der Antwort");

    // Nach der Wahl geht es um die gewählte Formulierung, mit leerem Verlauf.
    await waehle(p, "strong");
    gleich(await p.locator(".ki-antwort").count(), 2, "Antworten zur selben Stelle");
    await p.getByRole("button", { name: "Warum funktioniert diese Formulierung?" }).click();
    await p.locator(".ki-antwort").nth(2).waitFor();
    await weiter(p);
    gleich(await p.locator(".ki-antwort").count(), 0, "Antworten an der nächsten Stelle");

    const { rueckfragen } = await exportiert();
    gleich(rueckfragen.filter((r) => r.sessionId === andere).length, 3, "Rückfragen im Export");
    await bisZumEnde(p);
    await zumFeedback(p);
    await p.getByText("Deine Rückfragen an die KI").click();
    gleich(await p.locator(".ki-antwort:visible").count(), 3, "Rückfragen im Feedback");
    await handy(p.url(), "feedback-rueckfragen");
  });
});

await step("Rückfragen zu einer Stelle, die es nicht gibt, kosten nichts", async () => {
  const frage = (wohin, daten) =>
    page.request.post(`${BASE}/api/sessions/${wohin}/rueckfrage`, { data: { frage: "Warum?", gewaehlt: false, ...daten } });
  const sql = datenbank();
  const gezaehlt = () => sql.all("select sum(anzahl) n from ki_anfragen")[0].n;
  try {
    const vorher = gezaehlt();
    gleich((await frage("ses_gibtesnicht", { weg: [] })).status(), 404, "Fremdes Gespräch");
    gleich((await frage(id, {})).status(), 400, "Ohne Weg");
    gleich((await frage(id, { weg: ["gibtesnicht"] })).status(), 400, "Unbekannte Stelle");
    gleich((await frage(id, { weg: gespielt.map((o) => o.id) })).status(), 400, "Nach dem Ende");
    gleich(gezaehlt(), vorher, "Gezählte Anfragen");
  } finally {
    sql.close();
  }
});

await step("Der Verbrauch wird ausgewiesen", async () => {
  await page.goto(`${BASE}/daten`, { waitUntil: "networkidle" });
  const text = await page.textContent("main");
  if (!text.includes("Verbrauch")) throw new Error("Kein Abschnitt zum Verbrauch");
  if (!/Anfragen? an die KI: [\d,]+( Tausend)? Tokens hinein/.test(text)) {
    throw new Error("Kein gemessener Verbrauch trotz Rückfragen");
  }
  // Ein Eurobetrag waere eine Zahl, die schneller veraltet als die App.
  if (/\d+[,.]\d+\s*(Euro|EUR|€)/.test(text)) {
    throw new Error("Ein Eurobetrag steht in der App, der veraltet zwangsläufig");
  }
});

await step("Die Figur kann das Gespräch beenden", async () => {
  await imFenster(async (p) => {
    await starte(p, BASE);
    // Die schwächsten Antworten. Führt keine zum Abbruch, endet es regulär.
    const weg = await bisZumEnde(p, "break", "weak");
    if (weg.at(-1).end !== "persona") throw new Error("Kein Abbruch trotz schwacher Antworten");
    await p.getByText("Die Figur hat das Gespräch beendet.").waitFor();
    await zumFeedback(p);
    await p.getByText("Die Figur hat das Gespräch selbst beendet.").waitFor();
  });
});

await step("Replay ersetzt die Auswertung und zählt das Gespräch nicht doppelt", async () => {
  const stand = async () =>
    (await exportiert()).progress.map((f) => `${f.skillId}:${f.dataPoints}`).sort().join(" ");
  const vorher = await stand();
  if (!vorher) throw new Error("Kein Fortschritt nach der ersten Auswertung");

  await page.goto(`${sessionUrl}/feedback`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /neu spielen/ }).first().click();
  await page.locator("button.antwort").first().waitFor();
  // Mit dem Verwerfen der Auswertung muss auch ihr Anteil am Fortschritt weg sein.
  if ((await stand()) === vorher) throw new Error("Verworfene Auswertung zählt noch");

  // Das Radar stellt das angefangene Replay voran.
  const radarLink = () =>
    imFenster(async (start) => {
      await start.goto(BASE, { waitUntil: "networkidle" });
      return start.locator(".radar-lever a.button").getAttribute("href");
    });
  gleich(await radarLink(), `/train/${id}`, "Radar");
  await handy(sessionUrl, "replay-neu-antworten");
  const aktuell = async () => (await page.locator('.replay-steps [aria-current="step"]').innerText()).trim();
  gleich(await aktuell(), "1 Neu antworten", "Status vorher");

  const neu = await waehle(page, "strong");
  gleich(await aktuell(), neu.next ? "2 Zu Ende führen" : "3 Vergleichen", "Status nach der Antwort");
  gleich(await radarLink(), neu.next ? `/train/${id}` : `/train/${id}/feedback`, "Radar nach der Antwort");
  if (neu.next) {
    await weiter(page);
    await bisZumEnde(page, "strong");
  }
  await zumFeedback(page);
  gleich(await stand(), vorher, "Fortschritt nach dem Replay");
  gleich(await aktuell(), "3 Vergleichen", "Status nachher");
  const vergleich = await page.locator(".compare").innerText();
  if (!vergleich.includes(neu.text)) throw new Error(`Vergleich unvollständig: ${vergleich}`);
});

await step("Ein liegen gebliebener Entwurf ist nach dem Ende des Gesprächs weg", async () => {
  // Wer mitten im Speichern die Seite verlässt, behält den Entwurf. Bliebe er über
  // das Ende hinaus liegen, könnte er nach einem Replay Verworfenes zurückbringen.
  const schluessel = `entwurf:gespraech:${id}`;
  await page.evaluate((k) => sessionStorage.setItem(k, JSON.stringify({ weg: ["x"], replayVon: null })), schluessel);
  await page.goto(`${sessionUrl}/feedback`, { waitUntil: "networkidle" });
  gleich(await page.evaluate((k) => sessionStorage.getItem(k), schluessel), null, "Entwurf nach dem Feedback");
});

await step("Vergleich Vorher und Jetzt passt auf 390 und 360 px", async () => {
  await handy(`${sessionUrl}/feedback`, "replay-vergleich");
});

await step("Radar zeigt Wachstum ohne Zahl und startet die Übung", async () => {
  // Wachstum über Tage lässt sich nur mit direkt eingetragenen Bewertungen prüfen. Das Löschen unten räumt sie mit ab.
  const sql = datenbank();
  try {
    const [skill] = sql.all("select id, name from skills order by id limit 1");
    for (const [i, score] of [3, 3, 8].entries()) {
      const neu = `ses_radar_${i}`;
      const at = Date.now() - (3 - i) * 86400000;
      sql.run(
        `insert into user_sessions (id, scenario_id, persona_id, target_skill_ids, started_at, ended_at, ended_by)
          select ?, scenario_id, persona_id, target_skill_ids, ?, ?, 'user' from user_sessions where id = ?`,
        neu, at, at, id,
      );
      sql.run(
        `insert into evaluations (id, session_id, skill_id, observation, quote, next_step, source, confidence, score, created_at)
          values (?, ?, ?, 'Test', 'Test', 'Test', 'model_judgment', 'low', ?, ?)`,
        `evl_radar_${i}`, neu, skill.id, score, Date.now() + i,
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

await step("Ein freies Gespräch von früher: lesbar, aber nicht fortsetzbar", async () => {
  const sql = datenbank();
  const zug = (session, index, wer, text) =>
    sql.run(
      `insert into session_turns (id, session_id, turn_index, speaker, content, created_at)
        values (?, ?, ?, ?, ?, ?)`,
      `trn_${session}_${index}`, session, index, wer, text, Date.now(),
    );
  try {
    for (const [session, ende] of [["ses_frei_offen", null], ["ses_frei_fertig", Date.now()]]) {
      sql.run(
        `insert into user_sessions (id, scenario_id, persona_id, target_skill_ids, started_at, ended_at)
          select ?, scenario_id, persona_id, target_skill_ids, ?, ? from user_sessions where id = ?`,
        session, Date.now(), ende, id,
      );
      zug(session, 0, "user", "Mein eigener Satz von damals.");
      zug(session, 1, "persona", "Eine Antwort der KI.");
    }
    sql.run(
      `insert into evaluations (id, session_id, skill_id, observation, quote, alternative, next_step, source, confidence, score, replay_from_turn, created_at)
        values ('evl_frei', 'ses_frei_fertig', 'M1', 'Gut.', 'Mein eigener Satz', 'Besser so.', 'Weiter so.', 'model_judgment', 'low', 6, 0, ?)`,
      Date.now(),
    );
    await imFenster(async (p) => {
      await p.goto(`${BASE}/train/ses_frei_offen`, { waitUntil: "networkidle" });
      await p.getByText("freies Gespräch mit der KI").waitFor();
      await p.getByRole("button", { name: "Neu starten" }).waitFor();
      gleich((await schicke(BASE, "ses_frei_offen", ["a1"])).status, 409, "Fortsetzen");
      await handy(p.url(), "altes-gespraech");

      await p.goto(`${BASE}/train/ses_frei_fertig/feedback`, { waitUntil: "networkidle" });
      await p.locator(".quote").getByText("Mein eigener Satz").waitFor();
      await p.getByText("eingeschätzt von einem Modell").waitFor({ state: "attached" });
      gleich(await p.getByRole("button", { name: /neu spielen/ }).count(), 0, "Replay-Knöpfe");
    });
  } finally {
    for (const t of ["evaluations", "session_turns"]) sql.run(`delete from ${t} where session_id like 'ses_frei_%'`);
    sql.run("delete from user_sessions where id like 'ses_frei_%'");
    sql.close();
  }
});

await step("Zwei Geräte gleichzeitig: ein Stand gewinnt, das andere Gerät erfährt es", async () => {
  await imFenster((handyfenster) =>
    imFenster(async (rechner) => {
      const zwei = await starte(handyfenster, BASE);
      await rechner.goto(handyfenster.url(), { waitUntil: "networkidle" });
      const erster = Object.values(schritte(zwei))[0].options;
      const antworten = await Promise.all(erster.map((o) => schicke(BASE, zwei, [o.id]).then((r) => r.status)));
      gleich(antworten.filter((s) => s === 204).length, 1, `Angenommen (${antworten})`);
      gleich(antworten.filter((s) => s === 412).length, erster.length - 1, `Abgelehnt (${antworten})`);

      // Der Rechner weiß davon nichts und wählt etwas anderes.
      const [gewonnen] = (await exportiert()).turns.filter((t) => t.sessionId === zwei && t.speaker === "user");
      const andere = erster.find((o) => o.id !== gewonnen.optionId);
      await rechner.getByRole("button", { name: andere.text, exact: true }).click();
      await rechner.getByText("schon weiter").waitFor();
      await rechner.getByRole("link", { name: "Seite neu laden" }).click();
      await rechner.waitForFunction(
        (text) => document.querySelector(".bubble.user")?.textContent.includes(text),
        gewonnen.content,
      );
    }),
  );
});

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
    const eins = await starte(p, BASE);
    const url = p.url();
    const weg = ganzerWeg(schritte(eins), (o) => o.find((x) => x.effect === "weak") ?? o[0]);
    await schicke(BASE, eins, weg.slice(0, 2));
    // Ohne Pause dazwischen, auch mitten in das Neuladen hinein.
    await blaettern("back", "/train$", ".bubble", 0);
    await blaettern("forward", "/train/ses_", ".bubble.user", 2);

    await schicke(BASE, eins, weg);
    await p.goto(`${url}/feedback`, { waitUntil: "networkidle" });
    await p.locator(".quote").first().waitFor();
    await p.getByRole("button", { name: "neu spielen" }).first().click();
    await p.getByText("1 Neu antworten").waitFor();
    // Die ersetzte Auswertung darf nicht mehr dastehen.
    await blaettern("back", "/feedback$", ".quote", 0);
  } finally {
    await p.close();
  }
});

await step("Safari: Die eingefrorene Seite aus dem Speicher lädt den heutigen Stand", async () => {
  // Chromium friert Seiten mit no-store nicht ein. In echtem WebKit lief es genau
  // so ab: Seite wieder da, kein popstate, aber pageshow mit persisted (E86).
  await imFenster(async (p) => {
    const eins = await starte(p, BASE);
    await schicke(BASE, eins, ganzerWeg(schritte(eins)).slice(0, 1));
    await p.evaluate(() => {
      setTimeout(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    });
    await p.locator(".bubble.user").waitFor({ timeout: 8000 });
    gleich(await p.locator(".bubble.user").count(), 1, "Eigene Antworten");
  });
});

await step("Neu geladen mitten im Speichern: die Wahl ist genau einmal da", async () => {
  // Das Handy verwirft Seiten im Hintergrund und lädt sie beim Zurückkommen neu.
  await Promise.all(
    [0, 20, 60, 150, 400].map((ms) =>
      imFenster(async (p) => {
        const eins = await starte(p, BASE);
        const option = await waehle(p, "strong");
        await p.waitForTimeout(ms);
        await p.reload({ waitUntil: "networkidle" });
        await p.locator(".bubble.user").waitFor();
        gleich(await p.locator(".bubble.user").count(), 1, `Auf der Seite nach ${ms} ms`);
        await p.waitForTimeout(500);
        const eigene = (await exportiert()).turns.filter((t) => t.sessionId === eins && t.speaker === "user");
        gleich(eigene.map((t) => t.content).join("|"), option.text, `Gespeichert nach ${ms} ms`);
      }),
    ),
  );
});

await step("Rückfrage unterwegs: was währenddessen getippt wird, bleibt stehen", async () => {
  await imFenster(async (p) => {
    await starte(p, BASE);
    await p.getByText("Rückfrage an die KI").click();
    let durch;
    await p.route("**/rueckfrage", async (route) => {
      await new Promise((weiter) => (durch = weiter));
      await route.continue();
    });
    const sende = async (text) => {
      await p.fill("#frage", text);
      await p.getByRole("button", { name: "Frage stellen" }).click();
      await p.getByText("Die KI antwortet").waitFor();
    };

    await sende("Klingt das zu forsch?");
    await p.fill("#frage", "Und wenn niemand antwortet?");
    durch();
    await p.locator(".ki-antwort").waitFor();
    gleich(await p.inputValue("#frage"), "Und wenn niemand antwortet?", "Zweite Frage im Feld");

    // Wer schon weiter ist, findet die beantwortete Frage dort nicht noch einmal vor.
    await sende("Und wenn niemand antwortet?");
    await waehle(p, "strong");
    const fertig = p.waitForResponse("**/rueckfrage");
    durch();
    await (await fertig).finished();
    await p.locator(".ki-antwort").nth(1).waitFor();
    gleich(await p.inputValue("#frage"), "", "Feld nach dem Weitergehen");
    await p.reload({ waitUntil: "networkidle" });
    gleich(await p.inputValue("#frage"), "", "Entwurf nach dem Neuladen");
  });
});

await step("Doppeltipp: der zweite Tipp wählt keine Antwort und überspringt nichts", async () => {
  await imFenster(async (p) => {
    // Ohne weiches Rollen liegt das Neue sofort unter dem Finger.
    await p.emulateMedia({ reducedMotion: "reduce" });
    await starte(p, BASE);
    const doppelt = async (knopf) => {
      await knopf.scrollIntoViewIfNeeded();
      // Wer erst liest, tippt nicht gleich nach dem letzten Tipp.
      await p.waitForTimeout(600);
      const { x, y, width, height } = await knopf.boundingBox();
      for (const pause of [120, 700]) {
        await p.mouse.click(x + Math.min(60, width / 2), y + height / 2);
        await p.waitForTimeout(pause);
      }
    };
    for (let runde = 1; runde <= 2; runde++) {
      const steps = schritte(sessionId(p));
      const offen = await p.locator("button.antwort").allInnerTexts();
      const gut = Object.values(steps).flatMap((s) => s.options).find((o) => o.next && offen.includes(o.text));
      await doppelt(p.getByRole("button", { name: gut.text, exact: true }));
      gleich(await p.locator(".wirkung").count(), 1, `Rückmeldung nach Doppeltipp auf eine Antwort, Runde ${runde}`);
      await doppelt(p.getByRole("button", { name: "Weiter", exact: true }));
      gleich(await p.locator(".bubble.user").count(), runde, `Eigene Beiträge nach Doppeltipp auf „Weiter“, Runde ${runde}`);
    }

    // Der erste Tipp liegt hier noch auf der Seite davor.
    await bisZumEnde(p, "weak", "ok");
    await zumFeedback(p);
    const vorher = await p.locator(".bubble.user").count();
    await doppelt(p.getByRole("button", { name: /Diese Stelle neu spielen/ }).first());
    await p.waitForURL(/\/train\/ses_\w+$/);
    await p.locator("button.antwort, .wirkung").first().waitFor();
    gleich(await p.locator(".wirkung").count(), 0, "Rückmeldung ohne Wahl nach Doppeltipp auf „neu spielen“");
    if ((await p.locator(".bubble.user").count()) >= vorher) throw new Error("Neuer Versuch hat nichts verworfen");
  });
});

await step("Langsames Netz: ein Tipp vor dem Laden der Skripte zählt, und zwar einmal", async () => {
  // Der Service Worker lieferte die Skripte sonst an der Sperre vorbei.
  await imFenster(async (p) => {
    const offen = [];
    let zu = false;
    await p.route("**/*.js", async (route) => {
      if (zu) await new Promise((weiter) => offen.push(weiter));
      await route.continue();
    });
    let gefragt = 0;
    p.on("request", (r) => (gefragt += r.url().endsWith("/rueckfrage") ? 1 : 0));
    /** Lädt neu, tippt, bevor die Skripte da sind, und lässt sie dann durch. */
    const frueh = async (tippe) => {
      zu = true;
      await p.reload({ waitUntil: "commit" });
      await p.locator("button.antwort").first().waitFor();
      await tippe();
      zu = false;
      for (const weiter of offen.splice(0)) weiter();
    };

    await starte(p, BASE);
    await frueh(async () => {
      await p.locator(".rueckfrage summary").click();
      await p.fill("#frage", "Klingt das zu forsch?");
      await p.getByRole("button", { name: "Frage stellen" }).click();
    });
    await p.locator(".ki-antwort").first().waitFor();
    gleich(await p.locator(".gefragt strong").first().innerText(), "Klingt das zu forsch?", "Früh gestellte Frage");

    await frueh(() => p.getByRole("button", { name: "Was könnte ich hier sagen?" }).dblclick());
    await p.locator(".ki-antwort").nth(1).waitFor();
    await p.waitForLoadState("networkidle");
    gleich(gefragt, 2, "Fragen an die KI");
    gleich(await p.locator("[data-gemerkt]").count(), 0, "Noch als gemerkt gezeigt");

    const text = await p.locator("button.antwort").nth(1).innerText();
    await frueh(async () => {
      // Umentschieden: Es gilt der letzte Tipp.
      await p.locator("button.antwort").first().click();
      await p.locator("button.antwort").nth(1).dblclick();
      gleich(await p.locator("[data-gemerkt]").allInnerTexts().then(String), text, "Sichtbar gemerkt");
    });
    await p.locator(".wirkung").waitFor();
    await p.waitForLoadState("networkidle");
    gleich(await p.locator(".bubble.user").count(), 1, "Eigene Beiträge");
    if (!(await p.locator(".bubble.user").innerText()).includes(text)) throw new Error("Falsche Antwort gewählt");

    // Eine Wahl, die den Server nie erreicht hat, geht einem frühen Tipp vor. Gebremst,
    // denn auf einem schnellen Rechner fiele die falsche Reihenfolge nicht auf.
    await starte(p, BASE);
    await p.route("**/weg", (route) => route.abort());
    const erste = await p.locator("button.antwort").first().innerText();
    await p.locator("button.antwort").first().click();
    await p.getByText("Noch nicht gespeichert.").waitFor();
    await p.unroute("**/weg");
    const cdp = await p.context().newCDPSession(p);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
    await frueh(() => p.locator("button.antwort").nth(1).click());
    await p.locator(".wirkung").waitFor();
    await p.waitForLoadState("networkidle");
    gleich(await p.locator(".bubble.user").count(), 1, "Eigene Beiträge nach dem Entwurf");
    if (!(await p.locator(".bubble.user").innerText()).includes(erste)) throw new Error("Früher Tipp hat die Wahl überschrieben");
    gleich(await p.getByText("Noch nicht gespeichert.").count(), 0, "Meldung, dass etwas nicht gespeichert ist");
  }, { serviceWorkers: "block" });
});

await step("iPhone: Vorlesen wird mit dem Tipp auf den Schalter freigegeben", async () => {
  // So macht es WebKit auf dem iPhone: Bis einmal direkt nach einem Tipp
  // gesprochen wurde, bleibt jeder Aufruf ohne Fehler stumm.
  await imFenster(async (p) => {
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
    await starte(p, BASE);
    await p.getByLabel("Die Figur vorlesen lassen").check();
    const { reply } = await waehle(p, "strong");
    const gesprochen = await p.evaluate(() => window.gesprochen);
    gleich(gesprochen.length, 2, `Gesprochen: ${JSON.stringify(gesprochen)}`);
    gleich(gesprochen[1], reply, "Vorgelesene Reaktion");
  });
});

await step("Vorlesen lässt sich auch bei der letzten Antwort abschalten (WCAG 1.4.2)", async () => {
  await imFenster(async (p) => {
    await p.addInitScript(() => {
      window.spricht = "";
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      Object.defineProperty(window, "speechSynthesis", {
        value: {
          getVoices: () => [{ lang: "de-DE", localService: true, name: "Anna" }],
          cancel() { window.spricht = ""; },
          speak(u) { window.spricht = u.text; },
        },
      });
    });
    await starte(p, BASE);
    const schalter = p.getByLabel("Die Figur vorlesen lassen");
    await schalter.check();
    await bisZumEnde(p);
    if (!(await p.evaluate(() => window.spricht))) throw new Error("Die letzte Antwort wird nicht vorgelesen");
    await schalter.uncheck({ timeout: 3000 });
    gleich(await p.evaluate(() => window.spricht), "", "Spricht nach dem Abschalten");
    gleich(await schalter.evaluate((el) => el === document.activeElement), true, "Fokus bleibt auf dem Schalter");
    // Wer nichts vorlesen ließ, braucht ihn am Ende nicht.
    await p.reload({ waitUntil: "networkidle" });
    gleich(await schalter.count(), 0, "Schalter im beendeten Gespräch");
  });
});

await step("Was nicht bewertet wird, steht im Feedback und bekommt keinen Befund", async () => {
  await imFenster(async (p) => {
    await starte(p, BASE, "sc_gruppe_dazustossen");
    await bisZumEnde(p);
    await zumFeedback(p);
    const befunde = await p.locator(".card:has(.quote) h3").allTextContents();
    gleich(befunde.join(), "Einstieg", "Befunde");
    const text = await p.getByText("Geübt, aber nicht bewertet").innerText();
    if (!/Ungewissheit aushalten/.test(text) || !/Rahmen lesen/.test(text)) throw new Error(text);
  });
});

await step("Nach jedem Tipp steht das Neue im Bild, auch auf kleinen Bildschirmen", async () => {
  for (const viewport of [{ width: 360, height: 640 }, { width: 800, height: 360 }]) {
    await imFenster(async (p) => {
      await starte(p, BASE);
      const imBild = (welche) =>
        p
          .waitForFunction(
            (w) => {
              const alle = [...document.querySelectorAll(".bubble")];
              const { top } = alle.at(w).getBoundingClientRect();
              return top >= 0 && top < innerHeight / 2;
            },
            welche,
            { timeout: 5000 },
          )
          .catch(() => {
            throw new Error(`Nicht im Bild bei ${viewport.width}x${viewport.height}`);
          });
      for (let i = 0; i < 2; i++) {
        await waehle(p, "strong");
        await imBild(-2);
        await weiter(p);
        await p.locator("button.antwort").first().waitFor();
        const top = await p.waitForFunction(() => {
          const r = document.querySelector("#antworten").getBoundingClientRect();
          return r.bottom > 0;
        });
        await top.dispose();
      }
    }, { viewport });
  }
});

await step("Reduzierte Bewegung: kein weiches Rollen", async () => {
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
    await starte(p, BASE);
    await waehle(p, "strong");
    await p.waitForFunction(() => window.gerollt.length);
    if (await p.evaluate(() => window.gerollt.includes("smooth"))) throw new Error("Weiches Rollen");
  } finally {
    await kontext.close();
  }
});

await step("Alle Gespräche der Wissensbasis lassen sich öffnen, spielen und zählen genau einmal", async () => {
  const sql = datenbank();
  try {
    const dialoge = sql.all("select scenario_id s, persona_id p, steps from dialogs");
    if (dialoge.length < 26) throw new Error(`Nur ${dialoge.length} Gespräche`);
    for (const [i, d] of dialoge.entries()) {
      sql.run(
        `insert into user_sessions (id, scenario_id, persona_id, target_skill_ids, started_at)
          select ?, id, ?, target_skills, ? from scenarios where id = ?`,
        `ses_alle_${i}`, d.p, Date.now(), d.s,
      );
    }
    await Promise.all(
      dialoge.map(async (d, i) => {
        const was = `${d.s} mit ${d.p}`;
        const seite = await fetch(`${BASE}/train/ses_alle_${i}`);
        if (!(await seite.text()).includes("Wie antwortest du?")) throw new Error(`${was}: ${seite.status}`);
        const weg = ganzerWeg(JSON.parse(d.steps));
        gleich((await schicke(BASE, `ses_alle_${i}`, weg)).status, 204, was);
        gleich((await fetch(`${BASE}/train/ses_alle_${i}/feedback`)).status, 200, `Feedback ${was}`);
      }),
    );
    const soll = sql
      .all("select skill_id, count(distinct session_id) n from evaluations where score is not null group by 1")
      .map((z) => `${z.skill_id}:${z.n}`)
      .sort();
    const ist = (await exportiert()).progress.map((f) => `${f.skillId}:${f.dataPoints}`).sort();
    gleich(ist.join(" "), soll.join(" "), "Fortschritt");
  } finally {
    sql.close();
  }
});

await step("Gelöscht bleibt gelöscht, auch wenn noch ein Stand ankommt", async () => {
  await imFenster(async (p) => {
    const eins = await starte(p, BASE);
    const sql = datenbank();
    try {
      const [erste] = Object.values(schritte(eins))[0].options;
      sql.run("delete from user_sessions where id = ?", eins);
      await p.getByRole("button", { name: erste.text, exact: true }).click();
      await p.getByText("Dieses Gespräch gibt es nicht mehr.").waitFor();
      gleich(sql.all("select count(*) n from session_turns where session_id = ?", eins)[0].n, 0, "Beiträge");
    } finally {
      sql.close();
    }
  });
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
      const viel = `ses_viele_${i}`;
      sql.run(
        `insert into user_sessions (id, scenario_id, persona_id, target_skill_ids, started_at)
          select ?, scenario_id, persona_id, target_skill_ids, ? from user_sessions where id = ?`,
        viel, alt, id,
      );
      sql.run(
        `insert into session_turns (id, session_id, turn_index, speaker, content, created_at)
          values (?, ?, 0, 'user', 'Ein Satz.', ?)`,
        `trn_viele_${i}`, viel, alt,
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

await step("Laufendes Gespräch mit offener Rückfrage passt auf 390 und 360 px", async () => {
  await starte(page, BASE);
  await Promise.all([page.waitForResponse((r) => r.url().endsWith("/weg") && r.ok()), waehle(page, "strong")]);
  await handy(page.url(), "gespraech-laeuft");
});

// Jeder Kernpfad einmal mit echten Klicks, am Rechner und am Handy. Gezählt wird
// jede Meldung in der Konsole, nicht nur abgestürzter Code.
for (const [breite, hoehe] of [[1280, 900], [360, 800]]) {
  await step(`Alle Kernpfade bei ${breite} px: kein Überlauf, keine Konsolenfehler`, async () => {
    const context = await browser.newContext({ viewport: { width: breite, height: hoehe } });
    context.setDefaultTimeout(15_000);
    const meldungen = [];
    context.on("console", (m) => m.type() === "error" && meldungen.push(m.text().slice(0, 160)));
    context.on("weberror", (e) => meldungen.push(e.error().message.slice(0, 160)));
    const p = await context.newPage();
    const pruefe = async (wo) => {
      await p.waitForLoadState("networkidle");
      const zuBreit = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (zuBreit > 0) throw new Error(`${wo}: ${zuBreit} px Überlauf`);
      if (meldungen.length) throw new Error(`${wo}: ${meldungen[0]}`);
    };
    const zu = async (name) => {
      await p.getByRole("navigation").getByRole("link", { name, exact: true }).click();
      await p.locator(`nav a[aria-current="page"]:text-is("${name}")`).waitFor();
      await pruefe(name);
    };
    try {
      await p.goto(BASE, { waitUntil: "networkidle" });
      await pruefe("Heute");
      await zu("Training");
      await p.getByRole("link", { name: "Dating und Social" }).click();
      await p.waitForURL("**/train?welt=dating_social");
      await pruefe("Dating und Social");

      await starte(p, BASE);
      await bisZumEnde(p, "weak", "ok");
      await zumFeedback(p);
      await pruefe("Feedback");
      await p.getByRole("button", { name: /Diese Stelle neu spielen/ }).first().click();
      await p.waitForURL(/\/train\/ses_\w+$/);
      await bisZumEnde(p);
      await zumFeedback(p);
      await pruefe("Replay");
      await p.getByRole("link", { name: "Jetzt eine Mission für die echte Welt" }).click();
      await p.waitForURL("**/missions");
      await pruefe("Vom Feedback zur Mission");

      await zu("Event");
      const titel = `Messe ${breite}`;
      await p.fill("#title", titel);
      // Heute, damit genau diese Veranstaltung oben steht.
      await p.fill("#eventDate", new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }));
      await p.getByRole("button", { name: "Vorbereitung erzeugen" }).click();
      await p.getByRole("heading", { name: titel }).waitFor();
      await pruefe("Vorbereitung");
      await zu("Heute");
      await p.getByRole("link", { name: "Vorbereitung ansehen" }).click();
      await p.getByRole("link", { name: /Diese Mission anlegen/ }).first().click();
      await p.waitForURL("**/missions?*");
      await p.fill("#trigger", "ich ankomme");
      const handlung = `grüße ich bei ${breite} px zuerst`;
      await p.fill("#action", handlung);
      await p.getByRole("button", { name: "Mission speichern" }).click();
      await p.getByText("Gespeichert. Die Mission steht unten").waitFor();
      const offen = p.locator(".card", { hasText: handlung }).filter({ has: p.locator('input[name="actualOutcome"]') });
      await offen.locator('input[name="actualOutcome"]').fill("Es ging leicht");
      await offen.getByRole("button", { name: "Ergebnis speichern" }).click();
      await offen.waitFor({ state: "detached" });
      await pruefe("Mission aufgelöst");

      await zu("Reflexion");
      await p.fill("#situation", `Stand ${breite}`);
      await p.fill("#personRole", "Inhaber Tischlerei");
      await p.fill("#est", "6");
      await p.getByRole("button", { name: "Speichern" }).click();
      const einschaetzung = p.locator(".card", { hasText: `Stand ${breite}` }).filter({ has: p.locator('input[name="readInterestActual"]') });
      await einschaetzung.locator('input[name="readInterestActual"]').fill("4");
      await einschaetzung.getByRole("button", { name: "Nachtragen" }).click();
      await einschaetzung.waitFor({ state: "detached" });
      await pruefe("Einschätzung nachgetragen");

      await zu("Daten");
      const [download] = await Promise.all([
        p.waitForEvent("download"),
        p.getByRole("link", { name: "Daten herunterladen" }).click(),
      ]);
      JSON.parse(readFileSync(await download.path(), "utf8"));
      await p.getByRole("link", { name: "Figuren durchgehen" }).click();
      await p.getByRole("radio", { name: "stimmt", exact: true }).first().check();
      await p.getByRole("button", { name: "Text kopieren" }).click();
      // Mit oder ohne Zwischenablage: Die Seite sagt, was passiert ist.
      await p.getByRole("button", { name: "Kopiert" }).or(p.getByText("Der Text ist markiert")).waitFor();
      await pruefe("Figuren");
      await p.goto(`${BASE}/login`);
      await pruefe("Zugang");
    } finally {
      await context.close();
    }
  });
}

await step("Raeumt die eigenen Testdaten wieder ab", async () => {
  // Sonst sieht der naechste Testlauf einen bewerteten Fortschritt und die
  // Pruefung "noch keine Datenbasis" schlaegt aus dem falschen Grund fehl.
  await page.goto(`${BASE}/daten`, { waitUntil: "networkidle" });
  await page.fill("#confirm", "LOESCHEN");
  await page.click('button:has-text("Alle eigenen Daten löschen")');
  await page.waitForTimeout(1500);

  const daten = await (await page.request.get(`${BASE}/api/export`)).json();
  for (const key of ["sessions", "turns", "evaluations", "evaluationJobs", "rueckfragen", "missions", "calibrations", "reflections", "progress"]) {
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
