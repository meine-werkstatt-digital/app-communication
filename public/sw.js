/**
 * Service Worker.
 *
 * Zweck ist nicht Offline-Betrieb: die App braucht Datenbank und API, das
 * lässt sich nicht sinnvoll zwischenspeichern. Zweck ist erstens die
 * Installierbarkeit auf dem Handy und zweitens eine verständliche Seite statt
 * des Browser-Dinosauriers, wenn die Verbindung weg ist.
 *
 * Deshalb: Netz zuerst, Zwischenspeicher nur als Notnagel. Nichts von dem, was
 * der Nutzer sieht, ist jemals veraltet.
 */
const CACHE = "training-shell-v2";
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Einmal je Start des Service Workers die Offline-Seite auffrischen, sonst
// bliebe sie auf dem Stand der Installation stehen.
let refreshed = false;
async function refreshOffline() {
  if (refreshed) return;
  refreshed = true;
  const cache = await caches.open(CACHE);
  await cache.add(OFFLINE_URL).catch(() => {});
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  // Ein Formular, das der Browser selbst abschickt, weil React noch nicht bereit ist.
  // Ohne Netz geht es als Aufruf der Seite weiter, auf der es stand, also zur Offline-Seite.
  // Direkt gezeigt, fragte der Browser beim Neuladen, ob er noch einmal senden soll.
  if (request.method === "POST" && request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => Response.redirect(request.referrer || request.url, 303)));
    return;
  }
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Niemals zwischenspeichern: Seiten und API. Der Inhalt ist persönlich und
  // ändert sich laufend, ein alter Stand wäre schlimmer als eine Fehlermeldung.
  if (request.mode === "navigate") {
    const response = fetch(request);
    event.waitUntil(response.then(refreshOffline, () => {}));
    event.respondWith(response.catch(() => caches.match(OFFLINE_URL)));
    return;
  }
  if (url.pathname.startsWith("/api/")) return;

  // Statische Dateien: Zwischenspeicher zuerst, sonst Netz.
  event.respondWith(
    caches.match(request).then((hit) => hit ?? fetch(request)),
  );
});
