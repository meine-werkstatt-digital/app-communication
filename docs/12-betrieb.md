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
| `GEMINI_API_KEY` | für KI | Gespräche und Feedback melden, dass der Key fehlt. Alles andere läuft |
| `AI_PROVIDER` | nein | entscheidet nach vorhandenem Key. `fake` ist der Testbetrieb |
| `ANTHROPIC_API_KEY` | nur mit `AI_PROVIDER=anthropic` | |
| `MODEL_SIMULATION`, `MODEL_EVALUATION` | nein | Standard des Anbieters |
| `RETENTION_DAYS` | nein | 90 Tage |
| `KI_ANFRAGEN_PRO_TAG` | nein | 200, mit `fake` keine Grenze (E84) |

Bei Cloudflare mit `npx wrangler secret put NAME`, lokal in `.dev.vars`. Nicht in
`.env`-Dateien: deren Inhalt landet beim Build im Worker. `npm run preflight`
bricht dann ab.

`npm run check` prüft den eigenen Rechner und schlägt die Modellnamen beim
Anbieter nach. Modelle werden abgeschaltet, und ohne diese Prüfung fällt es erst
mitten im Gespräch auf.

### Grenzen und Zeitlimits

| Was | Wert | Danach |
|---|---|---|
| Falsche Zugangscodes je Anschluss | 10 in 15 Minuten | gesperrt, angemeldete Geräte laufen weiter |
| Eigene Beiträge je Gespräch | 20 | Gespräch endet (E45) |
| Anfragen an die KI je Tag | 200 | Schluss bis zum nächsten Tag (E84) |
| Warten auf eine Antwort der Figur | 50 s auf dem Server, 75 s im Browser | Meldung, Text bleibt im Feld |
| Bewertung samt Nachfrage | 2 Minuten | Meldung, neu starten möglich (E80) |
| Modellliste für `/api/health` | 10 s | als nicht abrufbar gemeldet |

## 3. Rauchtest

`npm run smoke` führt zwei Gespräche mit echter KI und fällt selbst ein Urteil.
Es braucht keine Datenbank, nur den Key in `.dev.vars`. Bremst der Anbieter einen
kostenlosen Key, wartet es jeweils eine Minute, nach drei Versuchen meldet es KEIN
URTEIL. Worauf es achtet:

1. Fällt der verdeckte Zustand über die Züge? Wenn nicht, ist die Simulation zu
   nett und das Training wertlos.
2. Steht jedes Feedback-Zitat wörtlich im Transkript?
3. Beendet die Figur das Gespräch, wenn Interesse und Geduld fallen?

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

Die Spracheingabe funktioniert in Chrome auf Android. Das ist derselbe Weg wie
am Desktop.

## 5. Wissensbasis und Schema ändern

Wissensbasis: YAML in `knowledge/` bearbeiten, `python3 knowledge/validate.py`,
`npm run seed`. Bei Cloudflare spielt sie das nächste `npm run deploy` ein.
Nutzerdaten bleiben unangetastet.

Schema: `src/db/schema.ts` anpassen, `npm run db:generate`, `npm run seed`.

## 6. Spracheingabe

Im Gespräch lässt sich auf "Sprechen statt tippen" umschalten. Das läuft über
die Web Speech API des Browsers, ohne zusätzlichen Dienst und ohne Kosten. Es
funktioniert in Chrome und Edge, in Firefox nicht. Safari bietet sie an, auf einem
echten Gerät ist sie dort ungetestet. Fehlt sie oder wird das Mikrofon abgelehnt,
bleibt die Texteingabe.

**Wichtig:** Chrome schickt die Aufnahme zur Erkennung an einen Dienst des
Browserherstellers. Für eine App mit persönlichen Gesprächen ist das eine
bewusste Entscheidung. Die Funktion ist standardmäßig aus.

Ausgewertet werden Sprechtempo und Füllwörter aus dem erkannten Text. Audio
wird nirgends gespeichert.

## 6a. Sprachausgabe

Getrennt davon lässt sich die Figur vorlesen ("Die Figur vorlesen lassen").
Auch das ist die Web Speech API, aber der Datenschutzfall ist ein anderer:
vorgelesen wird nur mit Stimmen, die der Browser als lokal meldet, es verlässt
nichts das Gerät. Gibt es keine deutsche, bietet die App das Vorlesen nicht an (E76). Deshalb steht an den beiden Schaltern ein unterschiedlicher Hinweis.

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
  verwendet werden, auf der kostenpflichtigen nicht. Gesprächsinhalte und
  Reflexionen gehen dorthin, deshalb wird für echte Inhalte Paid Tier empfohlen
  (E37). Die Entscheidung liegt beim Nutzer als Verantwortlichem.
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
npm run e2e:alle              # rund 75 Sekunden, startet eigene Server
```

`e2e:alle` führt vier Browsersuiten gleichzeitig aus, jede gegen den gebauten
Worker in Cloudflares Laufzeit und mit eigener Datenbank. `.dev.vars` und deine
lokalen Daten bleiben unberührt, ein Key ist nicht nötig.

| Suite | prüft | einzeln |
|---|---|---|
| `tests/e2e.mjs` | Oberfläche, Formulare, Handy, Meldung bei fehlendem Key | `npm run e2e`, Server mit `AI_PROVIDER=gemini` ohne Key |
| `tests/e2e-gespraech.mjs` | Gespräch bis Feedback | `npm run e2e:gespraech`, Server mit `AI_PROVIDER=fake` |
| `tests/e2e-zugang.mjs` | Zugangsschutz | `npm run e2e:zugang` |
| `tests/e2e-betrieb.mjs` | Tagesgrenze, Störungen, Serverlog | `npm run e2e:betrieb` |

Für die ersten beiden einzeln muss der Server laufen (`npm start`, in `.dev.vars`
`OHNE_ZUGANGSCODE=1`). Für alle wird Chromium gebraucht:
`npx playwright install chromium`.
