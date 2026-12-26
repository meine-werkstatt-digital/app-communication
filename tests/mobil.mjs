/**
 * Prüfung einer Ansicht auf schmalen Handys. Von beiden Browsersuiten benutzt.
 *
 * Geprüft wird, was sich messen lässt: kein horizontaler Überlauf, jedes
 * Bedienelement hat einen Namen und ist fingergroß, die Tab-Reihenfolge folgt
 * der Seite mit sichtbarem Fokus, keine Gedankenstriche im sichtbaren Text.
 */
export const HANDYS = [
  { width: 390, height: 844 },
  { width: 360, height: 800 },
  // Das schmalste, was noch vorkommt, und zugleich 400 Prozent Zoom am Rechner.
  { width: 320, height: 640 },
];

const FOKUSSIERBAR =
  "a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), " +
  "textarea:not([disabled]), select:not([disabled]), summary";

export async function pruefeAufHandy(browser, url, { bilder, name } = {}) {
  await Promise.all(
    HANDYS.map(async (viewport) => {
      const context = await browser.newContext({ viewport, hasTouch: true });
      const page = await context.newPage();
      const fehler = (text) => {
        throw new Error(`${viewport.width} px ${new URL(url).pathname}: ${text}`);
      };
      try {
        await page.goto(url, { waitUntil: "networkidle" });
        if (bilder && viewport.width === 390) {
          await page.screenshot({ path: `${bilder}/${name}.png`, fullPage: true });
        }

        // Zuerst die Tab-Reihenfolge, solange die Seite unberührt ist.
        const anzahl = await page.evaluate((auswahl) => {
          // Eine Gruppe von Auswahlknöpfen ist für die Tab-Taste ein einziger Halt.
          const halt = (el) => {
            if (el.type !== "radio") return true;
            const gruppe = [...document.getElementsByName(el.name)];
            return el === (gruppe.find((r) => r.checked) ?? gruppe[0]);
          };
          const sichtbar = [...document.querySelectorAll(auswahl)].filter(
            (el) => el.checkVisibility() && halt(el),
          );
          sichtbar.forEach((el, i) => (el.dataset.folge = String(i)));
          document.activeElement?.blur();
          window.scrollTo(0, 0);
          return sichtbar.length;
        }, FOKUSSIERBAR);
        // Die Gesprächsseite rollt beim Laden nach unten. Der erste Tab beginnt
        // deshalb ausdrücklich am Seitenanfang.
        await page.locator('[data-folge="0"]').focus();
        await page.keyboard.press("Shift+Tab");
        const imDatumsfeld = (folge) =>
          page.evaluate(
            (f) => document.activeElement?.type === "date" && document.activeElement.dataset.folge === f,
            folge,
          );
        for (let i = 0; i < anzahl; i++) {
          await page.keyboard.press("Tab");
          // Tag, Monat, Jahr und Kalender sind eigene Halte in einem Feld.
          for (let n = 0; n < 4 && (await imDatumsfeld(String(i - 1))); n++) {
            await page.keyboard.press("Tab");
          }
          const stand = await page.evaluate(() => {
            const el = document.activeElement;
            return {
              folge: el?.dataset.folge,
              was: el?.outerHTML.slice(0, 80),
              umriss: el ? getComputedStyle(el).outlineStyle : "none",
            };
          });
          if (stand.folge !== String(i)) fehler(`Tab Nummer ${i + 1} landet auf ${stand.was}`);
          if (stand.umriss === "none") fehler(`Kein sichtbarer Fokus: ${stand.was}`);
        }

        const befund = await page.evaluate(() => {
          // Aufgeklappt prüfen: auch die Messwerte müssen passen.
          document.querySelectorAll("details").forEach((d) => (d.open = true));
          const html = document.documentElement;
          const sichtbar = (s) =>
            [...document.querySelectorAll(s)].filter((el) => el.checkVisibility());
          const kurz = (el) => el.outerHTML.slice(0, 80);

          return {
            ueberlauf: html.scrollWidth - html.clientWidth,
            hinaus: sichtbar("body *")
              .filter((el) => !el.closest(".sr-only"))
              .filter((el) => el.getBoundingClientRect().right > html.clientWidth + 0.5)
              .map(kurz),
            ohneName: [
              ...sichtbar("input:not([type=hidden]), textarea, select").filter(
                (el) => !el.labels?.length && !el.getAttribute("aria-label"),
              ),
              ...sichtbar("a[href], button, summary").filter(
                (el) => !el.textContent.trim() && !el.getAttribute("aria-label"),
              ),
            ].map(kurz),
            zuKlein: sichtbar(
              "button, .button, summary, header nav a, label.check, a.tap, textarea, select, " +
                "input:not([type=hidden]):not([type=checkbox]):not([type=radio])",
            )
              .filter((el) => el.getBoundingClientRect().height < 43.5)
              .map(kurz),
            zuKleineSchrift: sichtbar(
              "input:not([type=checkbox]):not([type=radio]), textarea, select",
            ).filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16).length,
            striche: document.body.innerText.split("\n").filter((z) => /[—–]| - /.test(z)),
            hauptbereiche: document.querySelectorAll("main").length,
          };
        });

        if (befund.ueberlauf > 0) fehler(`${befund.ueberlauf} px horizontaler Überlauf`);
        if (befund.hinaus.length) fehler(`ragt rechts hinaus: ${befund.hinaus[0]}`);
        if (befund.ohneName.length) fehler(`ohne Beschriftung: ${befund.ohneName[0]}`);
        if (befund.zuKlein.length) fehler(`kleiner als 44 px: ${befund.zuKlein[0]}`);
        // Unter 16 px zoomt iOS beim Antippen ins Feld hinein.
        if (befund.zuKleineSchrift) fehler(`${befund.zuKleineSchrift} Felder unter 16 px Schrift`);
        if (befund.striche.length) fehler(`Gedankenstrich: ${befund.striche[0]}`);
        if (befund.hauptbereiche !== 1) fehler(`${befund.hauptbereiche} Hauptbereiche`);
      } finally {
        await context.close();
      }
    }),
  );
}
