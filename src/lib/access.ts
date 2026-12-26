/**
 * Ableitung des Zugangs-Cookies.
 *
 * Im Cookie steht bewusst nicht der Code selbst, sondern sein Hash. Wer das
 * Cookie sieht, kennt damit nicht den Code, den der Nutzer eingibt und
 * möglicherweise anderswo verwendet.
 *
 * Das ist kein Ersatz für echte Authentifizierung. Es ist ein Riegel für eine
 * Einzelnutzer-App, siehe Entscheidung E20.
 */

const PREFIX = "communication-training:";

/**
 * Kürzer lässt die App nicht zu (E82). Aus dem Cookie lässt sich der Code nicht
 * ablesen, aber ein kurzer Code lässt sich erraten, auch an der Bremse vorbei.
 */
export const MIN_CODE_LENGTH = 16;

/** Was am eingestellten Zugangscode nicht stimmt, oder `null`. */
export function codeProblem(code: string | undefined): "fehlt" | "zu kurz" | null {
  const length = code?.trim().length ?? 0;
  if (length === 0) return "fehlt";
  return length < MIN_CODE_LENGTH ? "zu kurz" : null;
}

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
