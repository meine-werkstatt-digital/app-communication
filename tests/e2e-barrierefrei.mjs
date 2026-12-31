/**
 * Barrierefreiheit nach WCAG 2.2 AA, soweit sie sich messen lässt.
 *
 *   npm run e2e:barrierefrei     (gegen einen Server mit AI_PROVIDER=fake)
 *
 * axe-core prüft jede Seite hell und dunkel, breit und schmal. Dazu kommen Regeln,
 * die axe nicht kennt: Feldränder, Pflichtfelder, Ausrichtung, Fokus.
 * Was kein Programm messen kann, etwa ob ein Vorleseprogramm angenehm klingt,
 * steht hier nicht und ist damit auch nicht belegt.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { bisZumEnde, schritte, sessionId, starte, waehle, weiter, zumFeedback } from "./training.mjs";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const EXECUTABLE = process.env.PLAYWRIGHT_CHROMIUM ?? undefined;
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const REGELN = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

const ANSICHTEN = [
  { name: "hell, 1280 px", viewport: { width: 1280, height: 900 }, colorScheme: "light" },
  { name: "dunkel, 360 px", viewport: { width: 360, height: 800 }, colorScheme: "dark" },
];

const results = [];
let failures = 0;
async function step(name, fn) {
  try {
    await fn();
    results.push(`OK   ${name}`);
  } catch (error) {
    results.push(`FAIL ${name}: ${String(error.message).slice(0, 1500)}`);
    failures += 1;
  }
}

/**
 * Wörter, die in der Oberfläche nichts verloren haben: Fachsprache aus der Entwicklung
 * oder englische Begriffe, für die es ein deutsches Wort gibt (E93). "Feedback" und
 * "Networking" sind geläufig und bleiben. "Event" steht nur in der Navigation, mehr passt
 * dort bei 360 px nicht hin.
 */
const FACHWOERTER =
  /\b(Replay|Transkript|Levels?|Discovery|Follow-up|Simulation|Skills?|Sessions?|Dashboard|Repository|YAML|Business Transition|Kalibrierung\w*|Szenari\w+|Modellaufruf\w*|[Pp]itch\w*|Befunde?)\b/;

/** Was axe auf der Seite findet, so wie sie gerade dasteht. */
async function axe(p, wo) {
  // Aufgeklappt: Auch was in einem details steht, muss stimmen.
  await p.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  await p.evaluate(AXE);
  const funde = await p.evaluate(
    (values) => window.axe.run(document, { runOnly: { type: "tag", values }, resultTypes: ["violations"] }),
    REGELN,
  );
  const text = await p.evaluate(() => `${document.title}\n${document.body.innerText}`);
  return [
    ...funde.violations.flatMap((v) =>
      v.nodes.slice(0, 3).map((n) => `${wo}: ${v.id} (${v.impact}) ${n.html.slice(0, 110)}`),
    ),
    ...text.split("\n").filter((z) => FACHWOERTER.test(z)).map((z) => `${wo}: Fachwort in „${z.slice(0, 110)}“`),
  ];
}

/** Läuft im Browser. Ränder von Eingabefeldern unter 3 zu 1 (WCAG 1.4.11). */
function schwacheRaender() {
  const farbe = (c) => c.match(/[\d.]+/g).map(Number);
  const hell = (c) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const grundVon = (el) => {
    let g = el;
    while (g && farbe(getComputedStyle(g).backgroundColor)[3] === 0) g = g.parentElement;
    return hell(farbe(getComputedStyle(g ?? document.body).backgroundColor).slice(0, 3));
  };
  const schwach = [];
  for (const el of document.querySelectorAll("input:not([type=hidden], [type=checkbox], [type=radio]), textarea, select")) {
    if (!el.checkVisibility()) continue;
    const rand = hell(farbe(getComputedStyle(el).borderTopColor).slice(0, 3));
    const grund = grundVon(el.parentElement);
    const wert = (Math.max(rand, grund) + 0.05) / (Math.min(rand, grund) + 0.05);
    if (wert < 3) schwach.push(`${el.id || el.name} ${wert.toFixed(2)}`);
  }
  return schwach;
}

const SEITEN = [
  "/", "/train", "/train?welt=dating_social", "/event", "/missions", "/reflect", "/daten",
  "/personas", "/login", "/login?fehler=code", "/gibt-es-nicht", "/offline.html",
];

const browser = await chromium.launch(EXECUTABLE ? { executablePath: EXECUTABLE } : {});

await Promise.all(
  ANSICHTEN.map(async ({ name, ...art }) => {
    const context = await browser.newContext(art);
    const p = await context.newPage();
    await step(`axe und Sprache: alle Seiten ohne Fund (${name})`, async () => {
      const funde = [];
      for (const pfad of SEITEN) {
        await p.goto(BASE + pfad, { waitUntil: "networkidle" });
        funde.push(...(await axe(p, pfad)));
      }
      if (funde.length) throw new Error(`${funde.length} Funde\n       ${funde.join("\n       ")}`);
    });
    await step(`Alle Seiten direkt und neu geladen: keine Konsolenfehler, kein Überlauf (${name})`, async () => {
      const funde = [];
      const melde = (text) => funde.push(`${new URL(p.url()).pathname}: ${text.slice(0, 160)}`);
      const konsole = (m) => m.type() === "error" && melde(m.text());
      const absturz = (e) => melde(e.message);
      p.on("console", konsole);
      p.on("pageerror", absturz);
      for (const pfad of SEITEN.filter((s) => s !== "/gibt-es-nicht")) {
        await p.goto(BASE + pfad, { waitUntil: "networkidle" });
        await p.reload({ waitUntil: "networkidle" });
        const befund = await p.evaluate(() => ({
          rand: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          strich: document.body.innerText.split("\n").find((z) => /[\u2014\u2013]| - /.test(z)),
        }));
        if (befund.rand > 0) melde(`${befund.rand} px Überlauf`);
        if (befund.strich) melde(`Gedankenstrich: ${befund.strich}`);
      }
      p.off("console", konsole);
      p.off("pageerror", absturz);
      if (funde.length) throw new Error(funde.join("\n       "));
    });
    await step(`Eingabefelder sind zu erkennen: Rand mindestens 3 zu 1 (${name})`, async () => {
      const funde = [];
      for (const pfad of ["/event", "/missions", "/reflect", "/daten", "/personas", "/login"]) {
        await p.goto(BASE + pfad, { waitUntil: "networkidle" });
        funde.push(...(await p.evaluate(schwacheRaender)).map((f) => `${pfad} ${f}`));
      }
      if (funde.length) throw new Error(funde.slice(0, 6).join(", "));
    });
    await step(`axe und Sprache: ein ganzes Training mit neuem Versuch ohne Fund (${name})`, async () => {
      const funde = [];
      await starte(p, BASE);
      funde.push(...(await axe(p, "Erste Antwort")));
      await waehle(p, "weak", "ok");
      funde.push(...(await axe(p, "Rückmeldung")));
      await weiter(p);
      await bisZumEnde(p, "weak", "ok");
      await zumFeedback(p);
      funde.push(...(await axe(p, "Feedback")));
      await p.getByRole("button", { name: /Diese Stelle neu spielen/ }).first().click();
      await p.waitForURL(/\/train\/ses_\w+$/);
      await p.locator("button.antwort").first().waitFor();
      funde.push(...(await axe(p, "Replay")));
      await bisZumEnde(p);
      await zumFeedback(p);
      funde.push(...(await axe(p, "Vergleich")));
      await p.goto(BASE, { waitUntil: "networkidle" });
      funde.push(...(await axe(p, "Startseite nach dem Training")));
      if (funde.length) throw new Error(`${funde.length} Funde\n       ${funde.join("\n       ")}`);
    });
    await context.close();
  }),
);

const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
context.setDefaultTimeout(15_000);
const page = await context.newPage();
const oeffne = (pfad) => page.goto(BASE + pfad, { waitUntil: "networkidle" });
const fokus = () =>
  page.evaluate(() => `${document.activeElement.tagName}: ${document.activeElement.textContent.slice(0, 40)}`);

await step("Gegenprobe: axe meldet einen eingebauten Fehler", async () => {
  await oeffne("/daten");
  await page.evaluate(() => document.querySelector("main").append(document.createElement("input")));
  if (!(await axe(page, "Probe")).length) throw new Error("Ein Feld ohne Namen fiel nicht auf");
});

await step("Pflichtfelder sind beschriftet, freiwillige nicht", async () => {
  for (const pfad of ["/event", "/missions", "/reflect"]) {
    await oeffne(pfad);
    const falsch = await page.evaluate(() =>
      [...document.querySelector("main form").elements]
        .filter((f) => f.labels?.length)
        .filter((f) => f.required !== f.labels[0].textContent.includes("Pflicht"))
        .map((f) => f.name),
    );
    if (falsch.length) throw new Error(`${pfad}: ${falsch.join(", ")}`);
  }
});

await step("Hinweise unter einem Feld gehören auch für Vorleseprogramme dazu", async () => {
  await oeffne("/reflect");
  const lose = await page.evaluate(() =>
    [...document.querySelectorAll("form :is(input, textarea) + p.muted")]
      .filter((p) => p.previousElementSibling.getAttribute("aria-describedby") !== p.id || !p.id)
      .map((p) => p.textContent.slice(0, 60)),
  );
  if (lose.length) throw new Error(lose.join(", "));
});

await step("Nur Leerzeichen im Pflichtfeld: verständlicher Hinweis auf Deutsch", async () => {
  await oeffne("/missions");
  await page.fill("#trigger", "   ");
  const hinweis = await page.locator("#trigger").evaluate((f) => f.validationMessage);
  if (!hinweis.includes("nur Leerzeichen")) throw new Error(hinweis);
  await page.fill("#trigger", "ich ankomme");
  if (!(await page.locator("#trigger").evaluate((f) => f.checkValidity()))) throw new Error("Hinweis bleibt stehen");
});

await step("Rückfrage mit der Tastatur: der Fokus bleibt auf dem Knopf", async () => {
  await starte(page, BASE);
  await page.locator(".rueckfrage summary").click();
  // Die Antwort kommt verzögert, damit der Zustand dazwischen sicher zu sehen ist.
  let anfragen = 0;
  await page.route("**/rueckfrage", async (route) => {
    anfragen += 1;
    await new Promise((r) => setTimeout(r, 600));
    await route.continue();
  });
  const knopf = page.locator(".rueckfrage .actions button").first();
  await knopf.focus();
  await page.keyboard.press("Enter");
  await page.getByText("Die KI antwortet …").waitFor();
  await page.keyboard.press("Enter");
  if (!(await fokus()).startsWith("BUTTON: Was könnte")) throw new Error(`Während der Antwort: ${await fokus()}`);
  await page.locator(".ki-antwort").first().waitFor();
  if (!(await fokus()).startsWith("BUTTON: Was könnte")) throw new Error(`Nach der Antwort: ${await fokus()}`);
  if (anfragen !== 1) throw new Error(`${anfragen} Anfragen statt einer`);
  await page.unroute("**/rueckfrage");
});

await step("Falscher Zugangscode: Das Feld nennt den Grund", async () => {
  await oeffne("/login?fehler=code");
  const text = await page.locator("#code").evaluate((f) =>
    f.getAttribute("aria-invalid") === "true" ? document.getElementById(f.getAttribute("aria-describedby"))?.textContent : null,
  );
  if (!text?.includes("Code stimmt nicht")) throw new Error(String(text));
});

await step("Installierte App dreht sich mit dem Handy", async () => {
  const manifest = await (await page.request.get(`${BASE}/manifest.webmanifest`)).json();
  if (manifest.orientation && manifest.orientation !== "any") throw new Error(manifest.orientation);
});

await step("Ein ganzes Training mit neuem Versuch nur mit der Tastatur, bei 320 px", async () => {
  const schmal = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const p = await schmal.newPage();
    /** Tabulator, bis der Fokus auf einem Element mit diesem Text steht. */
    const tab = async (text, hoechstens) => {
      for (let i = 0; i < hoechstens; i++) {
        await p.keyboard.press("Tab");
        const jetzt = await p.evaluate(() => {
          const el = document.activeElement;
          return { text: el.textContent.trim(), umriss: getComputedStyle(el).outlineStyle };
        });
        if (!(Array.isArray(text) ? text.includes(jetzt.text) : text.test(jetzt.text))) continue;
        if (jetzt.umriss === "none") throw new Error(`Fokus nicht zu sehen: ${jetzt.text.slice(0, 40)}`);
        return jetzt.text;
      }
      throw new Error(`Mit ${hoechstens} Tabs nicht erreicht: ${text}`);
    };
    const passt = async (wo) => {
      const rand = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (rand > 0) throw new Error(`${wo}: ${rand} px Überlauf`);
    };
    const ueberschrift = async (soll) => {
      const ist = await p.evaluate(() => document.activeElement.tagName);
      if (ist !== "H3") throw new Error(`${soll}: Fokus steht auf ${ist}`);
    };
    const bisZumFeedback = async () => {
      // Keine starke Antwort: Sind alle stark, bietet das Feedback keinen neuen Versuch an.
      const mittlere = Object.values(schritte(sessionId(p)))
        .flatMap((s) => s.options)
        .filter((o) => o.effect === "weak" || o.effect === "ok")
        .map((o) => o.text);
      for (;;) {
        await tab(mittlere, 30);
        await p.keyboard.press("Enter");
        await p.locator(".wirkung").waitFor();
        await ueberschrift("Nach der Antwort");
        await passt("Rückmeldung");
        await p.getByText("Wird gespeichert").waitFor({ state: "detached" });
        // Überschrift, dann "Warum die anderen", dann der Knopf.
        const knopf = await tab(/^(Weiter|Feedback ansehen)$/, 2);
        await p.keyboard.press("Enter");
        if (knopf !== "Weiter") break;
        await p.locator("button.antwort").first().waitFor();
        await ueberschrift("Nach Weiter");
      }
      await p.waitForURL("**/feedback");
      await p.waitForLoadState("networkidle");
      await passt("Feedback");
    };

    await p.goto(`${BASE}/train`, { waitUntil: "networkidle" });
    await tab(/^Dieses Training starten$/, 30);
    await p.keyboard.press("Enter");
    await p.waitForURL("**/train/ses_*");
    await p.waitForLoadState("networkidle");
    await bisZumFeedback();
    await tab(/^Diese Stelle neu spielen/, 30);
    await p.keyboard.press("Enter");
    await p.waitForURL(/\/train\/ses_\w+$/);
    await p.locator("button.antwort").first().waitFor();
    await bisZumFeedback();
  } finally {
    await schmal.close();
  }
});

await step("Kontrastmodus von Windows: gewählte Welt und eigene Antwort sind zu erkennen", async () => {
  const kontrast = await browser.newContext({ viewport: { width: 390, height: 844 }, forcedColors: "active" });
  try {
    const p = await kontrast.newPage();
    const rand = (stelle) =>
      p.locator(stelle).first().evaluate((el) => {
        const { borderTopWidth, borderTopColor } = getComputedStyle(el);
        return { breite: parseFloat(borderTopWidth), farbe: borderTopColor };
      });
    await p.goto(`${BASE}/train`, { waitUntil: "networkidle" });
    const gewaehlt = await rand(".actions .button[aria-current]");
    const andere = await rand(".actions .button:not([aria-current])");
    if (gewaehlt.breite <= andere.breite) throw new Error("Gewählte Welt sieht aus wie die andere");
    await starte(p, BASE);
    await waehle(p, "strong");
    const blase = await rand(".bubble.user");
    if (blase.breite < 1 || /^rgba.*, 0\)$/.test(blase.farbe)) throw new Error(`Eigene Antwort ohne Rahmen: ${blase.farbe}`);
  } finally {
    await kontrast.close();
  }
});

/** Alle Seiten mit Inhalt, dazu ein offenes Gespräch und ein Feedback. */
let messen;
await step("Ein offenes Gespräch und ein Feedback für die Messungen", async () => {
  const fertig = await starte(page, BASE);
  await bisZumEnde(page, "weak", "ok");
  await zumFeedback(page);
  messen = [
    "/", "/train", "/event", "/missions", "/reflect", "/daten", "/personas", "/login",
    `/train/${fertig}/feedback`, `/train/${await starte(page, BASE)}`,
  ];
});

/** Was breiter ist als die Seite oder als sein eigener Knopf. */
const zuBreit = () =>
  page.evaluate(() => {
    const abgeschnitten = [...document.querySelectorAll("button, .button, .tag, nav a, h2, h3, label, summary")]
      .filter((el) => el.checkVisibility() && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
      .map((el) => `abgeschnitten: ${el.textContent.slice(0, 40)}`);
    const rand = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    return rand > 0 ? [`${rand} px Überlauf`, ...abgeschnitten] : abgeschnitten;
  });
const klappeAuf = () =>
  page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));

await step("Größere Zeichen- und Zeilenabstände: nichts läuft über (WCAG 1.4.12)", async () => {
  for (const pfad of messen) {
    await oeffne(pfad);
    await klappeAuf();
    await page.evaluate(() => {
      const blatt = new CSSStyleSheet();
      blatt.replaceSync(
        "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important }" +
          " p { margin-bottom: 2em !important }",
      );
      document.adoptedStyleSheets = [blatt];
    });
    const funde = await zuBreit();
    if (funde.length) throw new Error(`${pfad}: ${funde[0]}`);
  }
});

await step("Schrift auf 200 Prozent: alles wächst mit, nichts läuft über (WCAG 1.4.4)", async () => {
  for (const pfad of messen) {
    await oeffne(pfad);
    await klappeAuf();
    const starr = await page.evaluate(() => {
      const texte = [...document.querySelectorAll("body *")].filter(
        (el) =>
          el.checkVisibility() &&
          (el.matches("input:not([type=checkbox], [type=radio]), textarea, select") ||
            [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.data.trim())),
      );
      const groesse = (el) => parseFloat(getComputedStyle(el).fontSize);
      const vorher = texte.map(groesse);
      document.documentElement.style.fontSize = "200%";
      return texte
        .filter((el, i) => groesse(el) < vorher[i] * 1.9)
        .map((el) => `wächst nicht mit: ${el.textContent.trim().slice(0, 40) || el.id}`);
    });
    const funde = [...starr, ...(await zuBreit())];
    if (funde.length) throw new Error(`${pfad}: ${funde[0]}`);
  }
});

await step("Mit der Tastatur ist immer zu sehen, wo man ist, und man kommt überall hin (WCAG 2.1.2, 2.4.7)", async () => {
  for (const pfad of messen) {
    await oeffne(pfad);
    // Die Anmeldung setzt den Fokus selbst ins Feld. Gezählt wird immer ab dem Seitenanfang.
    await page.locator(".skip").focus();
    await page.keyboard.press("Shift+Tab");
    const erwartet = await page.evaluate(
      () =>
        [...document.querySelectorAll("a[href], button, input, textarea, select, summary")].filter(
          (el) => el.checkVisibility() && !el.disabled && el.type !== "hidden" && el.tabIndex >= 0,
        ).length,
    );
    let besucht = 0;
    for (let tab = 0; tab < 200; tab++) {
      await page.keyboard.press("Tab");
      const fund = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return "ende";
        // Tag, Monat, Jahr und Kalender sind eigene Halte in einem Feld.
        if (el.dataset.besucht) return el.type === "date" ? "nochmal" : "ende";
        el.dataset.besucht = "1";
        const stil = getComputedStyle(el);
        const { top, bottom } = el.getBoundingClientRect();
        const ring = stil.outlineStyle !== "none" && parseFloat(stil.outlineWidth) >= 2;
        return ring && bottom > 0 && top < innerHeight ? "" : `unsichtbar: ${el.textContent.trim().slice(0, 40) || el.id}`;
      });
      if (fund === "ende") break;
      if (fund === "nochmal") continue;
      if (fund) throw new Error(`${pfad}: Fokus ${fund}`);
      besucht++;
    }
    // Von einer Gruppe Auswahlknöpfe hält die Tabtaste nur einmal.
    const gruppen = await page.evaluate(() => {
      const radios = [...document.querySelectorAll("input[type=radio]")].filter((el) => el.checkVisibility());
      return radios.length - new Set(radios.map((el) => el.name)).size;
    });
    if (besucht !== erwartet - gruppen) throw new Error(`${pfad}: ${besucht} von ${erwartet - gruppen} Elementen erreicht`);
  }
});

await context.close();

await browser.close();
console.log(results.join("\n"));
console.log(`\n${results.length - failures} von ${results.length} bestanden.`);
process.exit(failures ? 1 : 0);
