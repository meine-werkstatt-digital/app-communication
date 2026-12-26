# Communication Skills Training App

Ein persönliches Trainingssystem für praktische Kommunikationsfähigkeiten.
Vorbereitete Gespräche mit Antworten zur Auswahl, sofortiges Feedback und Aufgaben
in der echten Welt. Das Training läuft ohne KI, Gemini antwortet nur auf Rückfragen.

## Stand

**Phase 5 abgeschlossen, erste Erweiterungen gebaut.**

| Phase | Status |
|---|---|
| 1. Produktverständnis und Research-Plan | fertig |
| 2. Research, Literature Map, Evidence Map | fertig |
| 3. Kompetenzmodell | fertig |
| 4. Knowledge Base Networking und Business | fertig |
| 5. MVP | fertig |
| 6. Über den MVP hinaus | Szenarienvorschlag, Fortschritt, Event-Modus, Datenverwaltung, Welt 2, Tagesablauf, App fürs Handy |
| 7. Umbau auf vorbereitete Gespräche | fertig (E89, E90) |

**Was fehlt:** Rückfragen an die KI sind in der App nie mit einem echten Key gelaufen,
in der Entwicklungsumgebung gab es keinen. Dafür gibt es `npm run smoke`.

## Online bringen

Läuft kostenlos auf Cloudflare, Hosting und Datenbank zusammen. Drei Befehle.
Das Benutzerhandbuch mit Google-Key, Rauchtest und iPhone-Test:
**[`HANDOVER.md`](HANDOVER.md)**.

## Lokal starten

Braucht nur Node 22 (ab 22.19), kein Konto. Ohne Vorkenntnisse:
[`LOKAL-STARTEN.md`](LOKAL-STARTEN.md).

```bash
npm ci
cp .dev.vars.example .dev.vars   # läuft so, ohne Key
npm run seed                     # legt die lokale Datenbank an
npm run dev                      # http://localhost:3000
```

Mit `GEMINI_API_KEY` kommen die Rückfragen an die KI dazu. Das Modell ist
`gemini-3.5-flash-lite`, ersetzbar mit `GEMINI_MODEL`. Ohne Key läuft alles andere.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver |
| `npm run build` / `npm start` | Bauen und lokal in Cloudflares Laufzeit starten |
| `npm run deploy` | Zu Cloudflare bringen, beim ersten Mal und bei jedem Update |
| `npm run seed` | Tabellen anlegen und Wissensbasis einspielen (`-- --remote`: bei Cloudflare) |
| `npm run check` | Konfiguration prüfen und in Klartext ausgeben |
| `npm run check:regeln` | Lint-Katalog: Secrets, Kundendaten, Gedankenstriche, Platzhalter, Audit |
| `npm run typecheck` | TypeScript prüfen |
| `npm test` | Unit-Tests, darunter jeder Weg durch jedes Gespräch |
| `npm run e2e:alle` | Alle vier Browsersuiten, startet eigene Server (nach `seed` und `build`) |
| `npm run e2e` | Browserdurchlauf gegen einen laufenden Server ohne Key |
| `npm run e2e:gespraech` | Training bis Feedback gegen einen Server mit Fake-KI |
| `npm run e2e:zugang` | Zugangsschutz, startet eigene Server |
| `npm run e2e:betrieb` | Tagesgrenze und Störungen, startet eigene Server |
| `npm run preflight` | Startklar-Prüfung vor dem Livegang |
| `npm run smoke` | Drei echte Rückfragen an Gemini, braucht einen Key |
| `npm run db:generate` | Migration aus dem Schema erzeugen |
| `python3 knowledge/validate.py` | Wissensbasis auf Konsistenz prüfen |

Die Wissensbasis umfasst zwei Trainingswelten: Networking und Business sowie
Dating und Social.

Die Browsertests brauchen Chromium (`npx playwright install chromium`). Für
`npm run e2e` und `npm run e2e:gespraech` einzeln muss ein Server laufen, die
Basis-URL lässt sich über `E2E_BASE_URL` setzen.

## Auf dem Handy

Installierbare Web-App: in Chrome im Menü "App installieren", in Safari über Teilen
"Zum Home-Bildschirm".
Danach liegt sie als Symbol auf dem Startbildschirm und startet ohne
Browserleiste. Kein App Store, keine zweite Codebasis. Details in
`docs/12-betrieb.md`.

## Aufbau

```
app/                 Seiten und API-Routen (Next.js App Router)
  page.tsx           Heute: Tagesablauf, Aufwärmübung, Kalibrierung, Fähigkeiten
  train/             Szenarienauswahl mit Vorschlag, Gespräch, Feedback mit Replay
  event/             Vorbereitung auf eine konkrete Veranstaltung
  missions/          Missionen anlegen und auflösen
  reflect/           Reflexion über reale Gespräche
  daten/             Export, Aufbewahrung, Löschung
src/
  db/                Schema und Verbindung (Cloudflare D1)
  engine/            Gesprächslogik, Prompt für Rückfragen, Anbieter
  lib/               Server Actions, Kalibrierungsauswertung
knowledge/           Kuratierte Wissensbasis als YAML, Gespräche in dialoge/
docs/                Produktvision, Research, Entscheidungen, Architektur
tests/e2e.mjs        Browserdurchlauf
scripts/             Deployment, Seed, Prüfungen, Rauchtest
worker.ts            Einstieg auf Cloudflare: Zugangscode, App, Zeitplan
```

### Ein einziger Modellaufruf

Die Rückfrage an die KI, und nur, wenn der Nutzer sie abschickt. Höchstens 50 am Tag.

### Was ohne Modell entschieden wird

Alles außer Rückfragen: das Training samt Feedback, welches Szenario als
Nächstes vorgeschlagen wird (offene Mission vor wiederholter Schwäche vor
längstem Abstand) und welche Trainings vor einer Veranstaltung sinnvoll sind.
Das ist kostenlos, nachvollziehbar, testbar und funktioniert ohne Key.

## Grundregeln des Projekts

1. **Ehrlichkeit vor Hilfsbereitschaft.** Wenn eine Empfehlung nicht belegt ist,
   steht das dran. Kommunikationsmythen werden gekennzeichnet, nicht wiederholt.
   Reicht die Datenlage nicht, sagt die App das, statt einen Trend zu erfinden.
2. **Simplicity first.** Funktionierende Software vor perfekter Architektur.
   Eine Datenbank, ein Deployment, wenige Abhängigkeiten.
3. **Der Erfolgsmaßstab ist nicht die App.** Er ist die Anzahl realer Gespräche.
   Deshalb ist die Hauptmetrik die Zahl abgeschlossener Missionen, nicht die
   Zahl der Trainingssessions.
4. **Respekt ist keine Zusatzfunktion.** Grenzen erkennen und annehmen ist ein
   eigener trainierter Skill, kein Disclaimer. Zwei Szenarien sind per Design
   nicht zu gewinnen.

## Datenschutz

- Reale Personen werden nur mit einer Rolle erfasst, nie mit Namen. Das
  Formular erzwingt das.
- Unter `/daten` liegen Export als JSON, Löschung alter Gesprächsverläufe und
  vollständiges Löschen. Das Löschen verlangt ein getipptes Bestätigungswort.
- Ein Zugangscode (`APP_ACCESS_CODE`) schützt die App. Ohne Code bleibt sie
  geschlossen. Nur lokal öffnet `OHNE_ZUGANGSCODE=1` sie.
- Rohtranskripte werden nach 90 Tagen automatisch gelöscht.
- Nur abgeschickte Rückfragen samt vorbereitetem Verlauf gehen an Google. Die
  AVV-Lage ist noch ungeprüft, siehe `docs/01-entscheidungen.md`.

## Sprachregelung

Doku und Oberfläche auf Deutsch, weil das Training für deutschsprachige Events
gedacht ist. Code, Datenbankfelder und technische Bezeichner auf Englisch. Die
Wissensbasis stützt sich auf englischsprachige Forschung, siehe
`docs/03-literature-map.md`.
