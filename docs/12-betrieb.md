# Betrieb

Die Schritte zum Livegang stehen in `HANDOVER.md`. Hier steht, was dahinter
passiert.

## 1. Was bei Cloudflare läuft

```
Browser -> worker.ts           Zugangscode prüfen, Raten bremsen (E81, E82)
        -> Durable Object App  die Next-App (E80)
        -> D1                  Datenbank, Speicherort EU
Zeitplan, täglich 03:17 UTC -> alte Gesprächsverläufe löschen (E43)
```

Alles steht in `wrangler.jsonc`. `npm run deploy` legt an, was fehlt, baut,
prüft Größe und Geheimnisse, spielt Tabellen und Wissensbasis ein und
veröffentlicht. Beliebig oft wiederholbar.

Tarifgrenzen, mit denen gerechnet wurde (aus dem Gedächtnis, Stand 2026, bitte
bei Cloudflare nachsehen): 100.000 Aufrufe am Tag, Worker gepackt höchstens
3 MiB (die App hat rund 1,8, `npm run preflight` misst nach), D1 mit 5 GB und 100.000 geschriebenen Zeilen am Tag.

## 2. Einstellungen

| Name | Pflicht | Wirkung wenn leer |
|---|---|---|
| `APP_ACCESS_CODE` | ja, mindestens 16 Zeichen | die App bleibt geschlossen |
| `GEMINI_API_KEY` | nein | Rückfragen an die KI fehlen. Alles andere läuft, auch das ganze Training |
| `GEMINI_MODEL` | nein | `gemini-3.5-flash-lite` (E90) |
| `AI_PROVIDER` | nein | Gemini. `fake` gibt feste Testantworten |
| `RETENTION_DAYS` | nein | 90 Tage |
| `KI_ANFRAGEN_PRO_TAG` | nein | 50, mit `fake` keine Grenze (E84) |

Bei Cloudflare mit `npx wrangler secret put NAME`, lokal in `.dev.vars`. Nicht in
`.env`-Dateien: deren Inhalt landet beim Build im Worker. `npm run preflight`
bricht dann ab.

`npm run check` prüft den eigenen Rechner und schlägt das Modell beim Anbieter
nach. Modelle werden abgeschaltet, und ohne diese Prüfung fällt es erst bei der
nächsten Rückfrage auf.

### Grenzen und Zeitlimits

| Was | Wert | Danach |
|---|---|---|
| Falsche Zugangscodes je Anschluss | 10 in 15 Minuten | gesperrt, angemeldete Geräte laufen weiter |
| Rückfragen an die KI je Tag | 50 | Schluss bis zum nächsten Tag (E84). Das Training läuft weiter |
| Länge einer Rückfrage | 300 Zeichen | Meldung, Text bleibt im Feld |
| Warten auf die KI | 30 s auf dem Server, 45 s im Browser | Meldung, Text bleibt im Feld |
| Speichern einer Wahl | 20 s im Browser | Hinweis, wird von selbst nachgeholt |
| Modellliste für `/api/health` | 10 s | als nicht abrufbar gemeldet |

## 3. Rauchtest

`npm run smoke` stellt mit dem Key aus `.dev.vars` drei Rückfragen und zeigt Antworten
und Antwortzeit. Es braucht keine Datenbank. Lies die Antworten selbst: Passen sie zur
Lage, sind sie kurz, und rät die KI nach einem Nein nicht zum Nachhaken?

## 4. Auf dem Handy

Die App ist eine installierbare Web-App (PWA), ausgelegt auf **Android**.

Aufrufen, im Chrome-Menü "Zum Startbildschirm hinzufügen" oder "App
installieren". Danach liegt sie als Symbol auf dem Startbildschirm, startet
ohne Browserleiste und hat eigene Verknüpfungen (Training starten, Mission
anlegen, Reflexion) beim langen Antippen des Symbols.

Voraussetzung ist HTTPS. Auf einer öffentlichen Adresse ist das gegeben, lokal
über `http://localhost` ebenfalls.

Was dafür vorhanden ist: Manifest mit Vollbildmodus, Icons in 192 und 512
Pixeln plus ein maskierbares Icon (sonst schneidet Android das Symbol zu),
Service Worker, und eine verständliche Seite statt des Browser-Dinosauriers,
wenn die Verbindung fehlt.

**Kein App Store, keine native Hülle, keine zweite Codebasis.** Für einen
Nutzer wäre alles andere unverhältnismäßig.

## 5. Wissensbasis und Schema ändern

Wissensbasis: YAML in `knowledge/` bearbeiten, `python3 knowledge/validate.py`,
`npm run seed`. Bei Cloudflare spielt sie das nächste `npm run deploy` ein.
Nutzerdaten bleiben unangetastet.

Schema: `src/db/schema.ts` anpassen, `npm run db:generate`, `npm run seed`.

## 6. Vorlesen

Die Figur lässt sich vorlesen ("Die Figur vorlesen lassen"), über die Web Speech API des
Browsers. Benutzt werden nur Stimmen auf dem Gerät, es wird nichts übertragen. Gibt es
keine deutsche, bietet die App das Vorlesen nicht an (E76). Spracheingabe gibt es seit
E89 nicht mehr.

Fachlich ist es kein Komfortmerkmal. Wer mitliest, kann eine Antwort dreimal
durchgehen. Wer zuhört, muss beim ersten Mal verstehen, und genau das ist die
trainierte Fähigkeit (E44).

## 7. Datenschutz, offene Punkte

- **Cloudflare ist eine US-Gesellschaft.** Die Datenbank wird mit Speicherort EU
  angelegt. Das löst die Frage des Ortes, nicht die des Zugriffs: ein
  US-Unternehmen kann unter dem CLOUD Act zur Herausgabe verpflichtet werden.
  Gerechnet wird im nächstgelegenen Rechenzentrum, für die App selbst ist
  Westeuropa als Wunschort angegeben, nicht garantiert.
- **Die AVV-Lage beim AI-Anbieter hängt an der Abrechnungsstufe.** Bei Google
  Gemini dürfen auf der kostenlosen Stufe Eingaben zur Produktverbesserung
  verwendet werden, auf der kostenpflichtigen nicht. Dorthin gehen nur abgeschickte
  Rückfragen samt vorbereitetem Verlauf, nie Reflexionen oder Missionen (E37, E90).
- **Gebaut:** Export als JSON, automatische Löschung von Rohtranskripten nach
  Frist (E43), zusätzlich ein Knopf dafür, und vollständiges Löschen aller
  eigenen Daten. Alles unter `/daten`. Das Löschen verlangt ein getipptes
  Bestätigungswort und lässt die Wissensbasis stehen.
- **Eigentümerschaft wird geprüft** (E41), aber gegen eine Konstante, nicht
  gegen eine Anmeldung. Für einen zweiten Nutzer muss `USER` in
  `src/lib/access-control.ts` aus der Sitzung kommen.

## 8. Prüfung vor jedem Commit

```bash
npx tsc --noEmit
npm test
python3 knowledge/validate.py
npm run seed && npm run build
npm run e2e:alle              # rund anderthalb Minuten, startet eigene Server
```

`e2e:alle` führt fünf Browsersuiten gleichzeitig aus, jede gegen den gebauten
Worker in Cloudflares Laufzeit und mit eigener Datenbank. `.dev.vars` und deine
lokalen Daten bleiben unberührt, ein Key ist nicht nötig.

| Suite | prüft | einzeln |
|---|---|---|
| `tests/e2e.mjs` | Oberfläche, Formulare, Handy, Training ohne Key und ohne Netz | `npm run e2e`, Server mit `AI_PROVIDER=gemini` ohne Key |
| `tests/e2e-gespraech.mjs` | Training bis Feedback, Rückfragen, Replay, alle Gespräche einmal durch | `npm run e2e:gespraech`, Server mit `AI_PROVIDER=fake` |
| `tests/e2e-zugang.mjs` | Zugangsschutz | `npm run e2e:zugang` |
| `tests/e2e-betrieb.mjs` | Tagesgrenze, Störungen, Serverlog | `npm run e2e:betrieb` |
| `tests/e2e-barrierefrei.mjs` | WCAG 2.2 AA, soweit messbar (E92) | `npm run e2e:barrierefrei`, Server mit `AI_PROVIDER=fake` |

Für die ersten beiden und die Barrierefreiheit einzeln muss der Server laufen (`npm start`, in `.dev.vars`
`OHNE_ZUGANGSCODE=1`). Für alle wird Chromium gebraucht:
`npx playwright install chromium`.
