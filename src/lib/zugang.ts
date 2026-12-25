import { accessToken, constantTimeEqual, returnPath } from "./access";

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
): Promise<Response | null> {
  const code = env.APP_ACCESS_CODE;
  // Im Netz ist die Adresse sofort für alle offen. Ohne Code bleibt die App
  // deshalb zu, statt sich darauf zu verlassen, dass jemand daran denkt.
  if (!code?.trim()) return env.OHNE_ZUGANGSCODE === "1" ? null : einrichten();

  const { pathname, search } = new URL(request.url);
  if (PUBLIC.test(pathname)) return null;

  const cookie = /(?:^|;\s*)access=([^;]*)/.exec(request.headers.get("cookie") ?? "")?.[1] ?? "";
  if (constantTimeEqual(cookie, await accessToken(code))) return null;

  // Hintergrundabfragen der Seiten können mit einer Weiterleitung nichts
  // anfangen: der Chat würde die Anmeldeseite als Antwort der Figur zeigen.
  if (pathname.startsWith("/api/sessions/")) {
    return new Response("Der Zugang ist abgelaufen. Seite neu laden und Code eingeben.", {
      status: 401,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const back = request.method === "GET" ? returnPath(pathname + search) : "/";
  const location = back === "/" ? "/login" : `/login?${new URLSearchParams({ weiter: back })}`;
  return new Response(null, { status: 307, headers: { location, "cache-control": "no-store" } });
}

function einrichten(): Response {
  return new Response(
    `<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Noch ein Schritt</title>
    <style>
      :root { color-scheme: light dark; }
      body { font: 1rem/1.6 system-ui, sans-serif; max-width: 36rem; margin: 0 auto; padding: 24px; }
      pre { padding: 12px; border: 1px solid; border-radius: 8px; white-space: pre-wrap; overflow-wrap: anywhere; }
    </style>
  </head>
  <body>
    <h1>Noch ein Schritt</h1>
    <p>Die App läuft, hat aber noch keinen Zugangscode. Bis dahin bleibt sie geschlossen, weil diese Adresse für alle erreichbar ist.</p>
    <p>Im Projektordner ausführen und einen langen Code eingeben, am besten 16 Zeichen oder mehr:</p>
    <pre>npx wrangler secret put APP_ACCESS_CODE</pre>
    <p>Auf dem eigenen Rechner steht der Code in der Datei <code>.dev.vars</code>, Vorlage ist <code>.dev.vars.example</code>.</p>
    <p>Danach diese Seite neu laden.</p>
  </body>
</html>
`,
    {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    },
  );
}
