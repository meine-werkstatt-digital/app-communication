import { accessToken, codeProblem, constantTimeEqual, MIN_CODE_LENGTH, returnPath } from "./access";
import { absender, Bremse } from "./bremse";
import { seite, text } from "./antwort";

/**
 * Einfacher Zugangsschutz für eine Einzelnutzer-App (E20).
 *
 * Bewusst keine vollständige Authentifizierung: ein Nutzer, keine Rollen,
 * kein Passwort-Reset. Ein Zugangscode reicht und ist in Minuten geprüft.
 *
 * Läuft in worker.ts vor allem anderen. Was hier nicht freigegeben ist,
 * erreicht die App gar nicht erst (E81).
 */

/**
 * Was ohne Cookie abrufbar sein muss: die Anmeldung selbst und Dateien ohne
 * persönlichen Inhalt.
 *
 * Der Browser holt Manifest und Service Worker auf eigene Faust. Landet er
 * dabei auf der Anmeldeseite, lässt sich die App nicht installieren und die
 * Offline-Seite fehlt (E51).
 */
const PUBLIC =
  /^\/(?:login|api\/login|sw\.js|manifest\.webmanifest|offline\.html|favicon\.ico|icon-[\w-]+\.png|apple-icon-\d+\.png|_next\/static\/.*)$/;

/** Die Antwort an jemanden ohne Zugang, oder `null`: weiter zur App. */
export async function zugang(
  request: Request,
  env: Record<string, string | undefined> = process.env,
  bremse: Bremse = new Bremse(),
): Promise<Response | null> {
  const code = env.APP_ACCESS_CODE;
  const problem = codeProblem(code);
  // Im Netz ist die Adresse sofort für alle offen. Ohne Code bleibt die App
  // deshalb zu, statt sich darauf zu verlassen, dass jemand daran denkt.
  if (problem === "fehlt" && env.OHNE_ZUGANGSCODE === "1") return null;
  if (problem || !code) return einrichten(problem === "zu kurz");

  const { pathname, search } = new URL(request.url);
  if (PUBLIC.test(pathname)) {
    // Ohne Anmeldung wird nur gelesen. Einzige Ausnahme ist die Anmeldung selbst.
    // Sonst nähme /login auch Server Actions entgegen, und dass die App sie dort
    // ablehnt, ist ein Verhalten von Next und keine Zusage (E82).
    if (request.method === "GET" || request.method === "HEAD") return null;
    if (pathname === "/api/login" && request.method === "POST") return null;
    return text("Hier geht nur Lesen.", 405, { allow: "GET, HEAD" });
  }

  const cookie = /(?:^|;\s*)access=([^;]*)/.exec(request.headers.get("cookie") ?? "")?.[1] ?? "";
  if (cookie) {
    // Aus einem geratenen Code lässt sich das Cookie ausrechnen. Ohne diese
    // Zählung ginge das Raten an der Bremse der Anmeldung vorbei.
    const erwartet = await accessToken(code);
    const wer = `cookie ${absender(request)}`;
    if (bremse.gesperrt(wer)) return text("Zu viele Versuche. In 15 Minuten geht es wieder.", 429);
    if (constantTimeEqual(cookie, erwartet)) return null;
    bremse.merke(wer, cookie.slice(0, 64));
  }

  // Hintergrundabfragen der Seiten können mit einer Weiterleitung nichts
  // anfangen: der Chat würde die Anmeldeseite als Antwort der Figur zeigen.
  if (pathname.startsWith("/api/sessions/")) {
    return text("Der Zugang ist abgelaufen. Seite neu laden und Code eingeben.", 401);
  }

  const back = request.method === "GET" ? returnPath(pathname + search) : "/";
  const location = back === "/" ? "/login" : `/login?${new URLSearchParams({ weiter: back })}`;
  return new Response(null, { status: 307, headers: { location, "cache-control": "no-store" } });
}

function einrichten(zuKurz: boolean): Response {
  return seite(
    503,
    "Noch ein Schritt",
    `<p>${
      zuKurz
        ? `Der Zugangscode ist zu kurz. Er braucht mindestens ${MIN_CODE_LENGTH} Zeichen, sonst lässt er sich erraten. Bis dahin bleibt die App geschlossen.`
        : "Die App läuft, hat aber noch keinen Zugangscode. Bis dahin bleibt sie geschlossen, weil diese Adresse für alle erreichbar ist."
    }</p>
    <p>Im Projektordner ausführen und einen Code mit mindestens ${MIN_CODE_LENGTH} Zeichen eingeben:</p>
    <pre>npx wrangler secret put APP_ACCESS_CODE</pre>
    <p>Auf dem eigenen Rechner steht der Code in der Datei <code>.dev.vars</code>, Vorlage ist <code>.dev.vars.example</code>.</p>
    <p>Danach diese Seite neu laden.</p>`,
  );
}
