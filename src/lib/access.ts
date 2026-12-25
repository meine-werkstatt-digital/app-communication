/**
 * Ableitung des Zugangs-Cookies.
 *
 * Im Cookie steht bewusst nicht der Code selbst, sondern sein Hash. Wer das
 * Cookie sieht, kennt damit nicht den Code, den der Nutzer eingibt und
 * möglicherweise anderswo verwendet.
 *
 * Web Crypto statt node:crypto, weil die Middleware in der Edge-Runtime läuft
 * und dort keine Node-Module verfügbar sind.
 *
 * Das ist kein Ersatz für echte Authentifizierung. Es ist ein Riegel für eine
 * Einzelnutzer-App, siehe Entscheidung E20.
 */

const PREFIX = "communication-training:";

export async function accessToken(code: string): Promise<string> {
  const data = new TextEncoder().encode(PREFIX + code);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Vergleich in konstanter Zeit. Beide Seiten sind Hashes gleicher Länge,
 * deshalb verrät die Laufzeit nichts über den Code.
 */
export async function matchesCode(input: string, expected: string): Promise<boolean> {
  return constantTimeEqual(await accessToken(input), await accessToken(expected));
}

/**
 * Vergleicht zwei Geheimnisse beliebiger Laenge, ohne die Laenge zu verraten.
 *
 * `constantTimeEqual` steigt bei unterschiedlicher Laenge sofort aus. Bei zwei
 * Hashes ist das egal, sie sind immer gleich lang. Bei einem frei gewaehlten
 * Geheimnis wie CRON_SECRET waere es eine Auskunft. Deshalb erst hashen.
 */
export async function secretsMatch(a: string, b: string): Promise<boolean> {
  return constantTimeEqual(await accessToken(a), await accessToken(b));
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Wohin nach der Anmeldung: zurück auf die Seite, die gerade offen war (E77).
 *
 * Der Wert steht in der Adresse und kann von jedem stammen. Deshalb nur Seiten
 * dieser App, sonst führte ein präparierter Link nach der Anmeldung woandershin.
 */
export function returnPath(raw: unknown): string {
  if (typeof raw !== "string" || !raw.startsWith("/")) return "/";
  const base = "http://app.invalid";
  const url = URL.canParse(raw, base) ? new URL(raw, base) : null;
  if (url?.origin !== base || /^\/(?:\/|login|api\/)/.test(url.pathname)) return "/";
  url.searchParams.delete("_rsc");
  return url.pathname + url.search;
}
