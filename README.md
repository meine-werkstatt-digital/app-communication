# Communication Skills Training App

Ein persönliches Trainingssystem für praktische Kommunikationsfähigkeiten.
Kein Wissensvermittler, keine Quiz-App: ein Übungssystem mit Simulation,
präzisem Feedback und Aufgaben in der echten Welt.

## Stand

**Phase 5 abgeschlossen, erste Erweiterungen gebaut.**

| Phase | Status |
|---|---|
| 1. Produktverständnis und Research-Plan | fertig |
| 2. Research, Literature Map, Evidence Map | fertig |
| 3. Kompetenzmodell | fertig |
| 4. Knowledge Base Networking und Business | fertig |
| 5. MVP | fertig |
| 6. Über den MVP hinaus | Szenarienvorschlag, Fortschritt, Event-Modus, Datenverwaltung, Welt 2, Tagesablauf, Spracheingabe, Android-App |

**Was fehlt:** Simulation und Bewertung sind nie gegen die echte API gelaufen,
weil in der Entwicklungsumgebung kein API-Key vorhanden war. Beide Pfade sind
über Unit-Tests abgedeckt, der erste echte Durchlauf steht aus. Dafür gibt es
`npm run smoke`.

## Online bringen

Läuft kostenlos auf Cloudflare, Hosting und Datenbank zusammen. Drei Befehle.
Das Benutzerhandbuch mit Google-Key, Rauchtest und iPhone-Test:
**[`HANDOVER.md`](HANDOVER.md)**.

## Lokal starten

Braucht nur Node 22 (ab 22.19), kein Konto. Ohne Vorkenntnisse:
[`LOKAL-STARTEN.md`](LOKAL-STARTEN.md).

```bash
npm ci
cp .dev.vars.example .dev.vars   # Testbetrieb ohne KI voreingestellt
npm run seed                     # legt die lokale Datenbank an
npm run dev                      # http://localhost:3000
```

Als AI-Anbieter ist Google Gemini vorgesehen (`AI_PROVIDER=gemini` und
`GEMINI_API_KEY`). Anthropic geht über `AI_PROVIDER=anthropic` und
`ANTHROPIC_API_KEY`, der Code spricht beide über dieselbe Schnittstelle
(`src/engine/providers/`).

Ohne API-Key laufen Missionen, Kalibrierung und Reflexion. Die Simulation und
das Feedback melden dann verständlich, dass der Key fehlt.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver |
| `npm run build` / `npm start` | Bauen und lokal in Cloudflares Laufzeit starten |
| `npm run deploy` | Zu Cloudflare bringen, beim ersten Mal und bei jedem Update |
| `npm run seed` | Tabellen anlegen und Wissensbasis einspielen (`-- --remote`: bei Cloudflare) |
| `npm run check` | Konfiguration prüfen und in Klartext ausgeben |
| `npm run typecheck` | TypeScript prüfen |
| `npm test` | Unit-Tests (Metriken, Kalibrierung, Streamfilter) |
| `npm run e2e:alle` | Alle vier Browsersuiten, startet eigene Server (nach `seed` und `build`) |
| `npm run e2e` | Browserdurchlauf gegen einen laufenden Server ohne Key |
| `npm run e2e:gespraech` | Der ganze Gesprächsweg gegen einen Server mit Fake-KI |
| `npm run e2e:zugang` | Zugangsschutz, startet eigene Server |
| `npm run e2e:betrieb` | Tagesgrenze und Störungen, startet eigene Server |
| `npm run preflight` | Startklar-Prüfung vor dem Livegang |
| `npm run smoke` | Ein echtes Gespräch gegen die API, braucht einen Key |
| `npm run db:generate` | Migration aus dem Schema erzeugen |
| `python3 knowledge/validate.py` | Wissensbasis auf Konsistenz prüfen |

Die Wissensbasis umfasst zwei Trainingswelten: Networking und Business sowie
Dating und Social.

Die Browsertests brauchen Chromium (`npx playwright install chromium`). Für
`npm run e2e` und `npm run e2e:gespraech` einzeln muss ein Server laufen, die
Basis-URL lässt sich über `E2E_BASE_URL` setzen.

## Auf dem Handy

Installierbare Web-App für Android: aufrufen, im Chrome-Menü "App installieren".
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
  engine/            Simulation, Bewertung, Metriken, Prompts
  lib/               Server Actions, Kalibrierungsauswertung
knowledge/           Kuratierte Wissensbasis als YAML
docs/                Produktvision, Research, Entscheidungen, Architektur
tests/e2e.mjs        Browserdurchlauf
scripts/             Deployment, Seed, Prüfungen, Rauchtest
worker.ts            Einstieg auf Cloudflare: Zugangscode, App, Zeitplan
```

### Drei Modellaufrufe, klar getrennt

| Aufruf | Wann | Besonderheit |
|---|---|---|
| Simulation | pro Gesprächszug, gestreamt | Die Figur führt einen verdeckten Zustand mit, der fallen kann. Sinkt Interesse oder Geduld unter die Schwelle, beendet sie das Gespräch. |
| Bewertung | einmal am Ende | Strukturierte Ausgabe. Bekommt bewusst nicht das Skill-Profil des Nutzers, damit sie nicht findet, was sie erwartet. |
| Coach | später, alle paar Sessions | Noch nicht gebaut. |

### Was ohne Modell entschieden wird

Zwei Dinge laufen bewusst als Regel, nicht über die API: welches Szenario als
Nächstes vorgeschlagen wird (offene Mission vor wiederholter Schwäche vor
längstem Abstand) und welche Trainings vor einer Veranstaltung sinnvoll sind.
Beides ist damit kostenlos, nachvollziehbar, testbar und funktioniert ohne Key.

### Was maschinell gemessen wird, ohne Modell

Anschlussfragenquote, Boomerasking, Redeanteil und Selbstoffenbarung werden aus
dem Transkript gerechnet, nicht geschätzt. Diese Werte gehen als feststehende
Tatsachen in die Bewertung ein, damit das Modell ihnen nicht widerspricht.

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
- Gesprächsinhalte gehen an den AI-Anbieter. Die AVV-Lage ist noch ungeprüft,
  siehe `docs/01-entscheidungen.md`.

## Sprachregelung

Doku und Oberfläche auf Deutsch, weil das Training für deutschsprachige Events
gedacht ist. Code, Datenbankfelder und technische Bezeichner auf Englisch. Die
Wissensbasis stützt sich auf englischsprachige Forschung, siehe
`docs/03-literature-map.md`.
