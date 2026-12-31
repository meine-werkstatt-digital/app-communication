/**
 * Handgriffe für das Training, von allen Browsersuiten benutzt.
 *
 * Die Antworten stehen gemischt auf der Seite, und die Figur wechselt. Welcher
 * Knopf welche Wirkung hat, sagt deshalb die Datenbank.
 */
import { datenbank } from "./datenbank.mjs";

export const sessionId = (p) => new URL(p.url()).pathname.split("/")[2];

/** Startet ein Gespräch über den Knopf in der App. */
export async function starte(p, base, szenario = "sc_kaffeeschlange") {
  await p.goto(`${base}/train`, { waitUntil: "networkidle" });
  await p.locator(`form:has(input[value="${szenario}"]) button`).first().click();
  await p.waitForURL("**/train/ses_*", { timeout: 15000 });
  await p.locator("button.antwort").first().waitFor();
  await p.waitForLoadState("networkidle");
  return sessionId(p);
}

/** Die Schritte des Dialogs, der zu diesem Gespräch gehört. */
export function schritte(id) {
  const sql = datenbank();
  try {
    const [zeile] = sql.all(
      `select d.steps from dialogs d join user_sessions s
        on s.scenario_id = d.scenario_id and s.persona_id = d.persona_id where s.id = ?`,
      id,
    );
    return JSON.parse(zeile.steps);
  } finally {
    sql.close();
  }
}

/** Ein Weg bis zum Ende. `wahl` sucht je Schritt die Antwort aus. */
export function ganzerWeg(steps, wahl = (optionen) => optionen.find((o) => o.effect === "strong")) {
  const weg = [];
  for (let schritt = Object.values(steps)[0]; schritt; ) {
    const option = wahl(schritt.options);
    weg.push(option.id);
    schritt = option.next ? steps[option.next] : null;
  }
  return weg;
}

/**
 * Tippt auf eine Antwort mit der gewünschten Wirkung, sonst auf irgendeine andere.
 * Gibt die gewählte Antwort zurück.
 */
export async function waehle(p, ...wirkungen) {
  const alle = Object.values(schritte(sessionId(p))).flatMap((s) => s.options);
  await p.locator("button.antwort").first().waitFor();
  const texte = await p.locator("button.antwort").allInnerTexts();
  const da = alle.filter((o) => texte.includes(o.text));
  const option =
    wirkungen.map((w) => da.find((o) => o.effect === w)).find(Boolean) ?? da.find((o) => o.effect !== "break");
  // Am rechten Rand: Die Knöpfe davor liegen links. So schnell, wie der Test tippt, gälte
  // ein Klick in ihrer Nähe je nach Schriftart als Doppeltipp (E96).
  const knopf = p.getByRole("button", { name: option.text, exact: true });
  const { width } = await knopf.boundingBox();
  await knopf.click({ position: { x: width - 12, y: 12 } });
  await p.locator(".wirkung").waitFor();
  return option;
}

export const weiter = (p) => p.getByRole("button", { name: "Weiter", exact: true }).click();

/** Spielt von der aktuellen Stelle bis zum Schluss. */
export async function bisZumEnde(p, ...wirkungen) {
  const gewaehlt = [];
  for (;;) {
    const option = await waehle(p, ...(wirkungen.length ? wirkungen : ["strong"]));
    gewaehlt.push(option);
    if (!option.next) return gewaehlt;
    await weiter(p);
  }
}

/** Wartet, bis alles gespeichert ist, und öffnet das Feedback. */
export async function zumFeedback(p) {
  await p.getByRole("link", { name: "Feedback ansehen" }).click();
  await p.waitForURL("**/feedback");
  await p.waitForLoadState("networkidle");
}

/** Schickt einen Weg an der Oberfläche vorbei, wie von einem anderen Gerät. */
export const schicke = (base, id, weg) =>
  fetch(`${base}/api/sessions/${id}/weg`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ weg }),
  });
