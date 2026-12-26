import { absender, Bremse } from "./bremse";
import { seite, text } from "./antwort";
import { zugang } from "./zugang";

/** Größer ist keine Anmeldung. Der Rest wird gar nicht erst gelesen. */
const MAX_LOGIN_BYTES = 4096;

const bremseFuerAlle = new Bremse();

/**
 * Alles, was zwischen dem Netz und der Next-App liegt. worker.ts ruft nur das hier.
 *
 * `zurApp` reicht die Anfrage an das Durable Object weiter und wird je Versuch
 * neu aufgerufen.
 */
export async function eingang(
  request: Request,
  zurApp: (request: Request) => Promise<Response>,
  env: Record<string, string | undefined> = process.env,
  bremse: Bremse = bremseFuerAlle,
): Promise<Response> {
  const geschlossen = await zugang(request, env, bremse);
  if (geschlossen) return geschlossen;
  const { pathname } = new URL(request.url);
  if (pathname !== "/api/login" || request.method !== "POST") return weiterreichen(request, zurApp);

  const koerper = await leseBis(request, MAX_LOGIN_BYTES);
  if (!koerper) return text("Die Anfrage ist zu groß.", 413);

  // Prüfen und Zählen ohne Wartezeit dazwischen, und beides vor der Antwort der
  // App. Sonst kämen viele gleichzeitige Versuche durch.
  const wer = `anmeldung ${absender(request)}`;
  if (bremse.gesperrt(wer)) {
    return new Response(null, {
      status: 303,
      headers: { location: "/login?fehler=zuviel", "cache-control": "no-store" },
    });
  }
  bremse.merke(wer, crypto.randomUUID());
  const antwort = await weiterreichen(
    // `manual`, sonst folgt schon der Worker der Weiterleitung, und das Cookie geht verloren.
    new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body: koerper,
      redirect: "manual",
    }),
    zurApp,
  );
  if (antwort.headers.has("set-cookie")) bremse.vergiss(wer);
  return antwort;
}

/** Liest den Inhalt, oder gibt `null` zurück, sobald er größer ist als erlaubt. */
async function leseBis(request: Request, hoechstens: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const leser = request.body?.getReader();
  const alles = new Uint8Array(hoechstens);
  let laenge = 0;
  while (leser) {
    const { done, value } = await leser.read();
    if (done) break;
    if (laenge + value.byteLength > hoechstens) {
      await leser.cancel().catch(() => {});
      return null;
    }
    alles.set(value, laenge);
    laenge += value.byteLength;
  }
  return alles.slice(0, laenge);
}

/**
 * Reicht an die App weiter und fängt ab, wenn sie gerade nicht da ist: Bei jedem
 * Deployment startet Cloudflare das Durable Object neu, Anfragen in diesem Moment
 * scheitern. Ohne das hier stünde da eine englische Fehlerseite von Cloudflare.
 *
 * Nur Lesen wird wiederholt. Bei einem Beitrag oder einer Notiz ist offen, ob der
 * erste Versuch schon gewirkt hat, das entscheidet der Nutzer (E83).
 */
export async function weiterreichen(
  request: Request,
  zurApp: (request: Request) => Promise<Response>,
  pauseMs = 200,
): Promise<Response> {
  const lesen = request.method === "GET" || request.method === "HEAD";
  for (let versuch = 1; ; versuch++) {
    try {
      return await zurApp(request);
    } catch (error) {
      console.error(`[eingang] Versuch ${versuch}, ${request.method}:`, error);
      if (!lesen || versuch >= 3) return stoerung(request);
      await new Promise((r) => setTimeout(r, pauseMs * versuch));
    }
  }
}

function stoerung(request: Request): Response {
  const { pathname } = new URL(request.url);
  if (pathname.startsWith("/api/sessions/")) {
    return text("Die App ist gerade nicht erreichbar. Gleich noch einmal versuchen.", 503);
  }
  return seite(
    503,
    "Gerade nicht erreichbar",
    `<p>Die App startet vermutlich neu, etwa nach einem Update. Gespeichertes bleibt erhalten. Warte einen Moment und versuche es noch einmal.</p>
    <p><a class="button" href="${request.method === "GET" ? "" : "/"}">Noch einmal versuchen</a></p>`,
    { "retry-after": "5" },
  );
}
