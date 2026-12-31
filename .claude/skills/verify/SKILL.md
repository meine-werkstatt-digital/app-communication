---
name: verify
description: Prüft app-communication vor einem Pull Request. Typprüfung, Wissensbasis, Unit-Tests, Regelkatalog, Build, alle fünf Browsersuiten, 360 px und Desktop, Fake-Anbieter, keine echten Keys.
---

# verify

Vor jedem Pull Request ausführen. Ergebnis kurz in den PR schreiben: was
geprüft, was grün, was offen.

Grenzen: 0 EUR, keine echten API-Keys, keine Kundendaten. `AI_PROVIDER=fake`
für den Gesprächsweg. `npm run smoke` gegen einen echten Key nicht starten.
`SMOKE_ALLOW_FAKE=1 npm run smoke` nur, wenn der Auftrag den Rauchtest nennt.

Voraussetzung: Node 22 und Python mit PyYAML. Eine Datenbank muss niemand
einrichten: `npm run seed` legt die lokale D1 unter `.wrangler/state` an.
Chromium für die Browsersuiten: `npx playwright install chromium`, falls es
noch keins gibt.

## 1. Installieren und Wissensbasis

```bash
npm ci
python3 knowledge/validate.py
```

`validate.py` braucht PyYAML. Fehlt das Paket: `pip install pyyaml`.

## 2. Typprüfung und Unit-Tests

```bash
npm run typecheck
npm test
npm run check:regeln
```

## 3. Datenbank und Konfiguration

```bash
npm run seed
```

Mit Fake-Anbieter muss `npm run check` genau einen Punkt melden, den Fake.
Mehr heißt: Datenbank oder Wissensbasis sind kaputt. Weniger heißt: der Fake
wird nicht mehr als Fehler gemeldet.

```bash
AI_PROVIDER=fake OHNE_ZUGANGSCODE=1 npm run check
```

Erwartet: Exitcode ungleich 0, Zeile `FEHLT AI_PROVIDER`, danach
`1 Punkt offen`. Ohne `OHNE_ZUGANGSCODE=1` und ohne Code in `.dev.vars` kommt
`FEHLT APP_ACCESS_CODE` dazu (E81). Das ist dann kein Fehler der Prüfung.

`npm run preflight` nur vor einem Deployment, nicht als Ersatz für diesen
Skill.

## 4. Build

```bash
npm run build
```

## 5. Alle fünf Browsersuiten

Ein Befehl, nach dem Build. Er startet eigene Server in Cloudflares Laufzeit
(`wrangler dev`), jeder mit einer Kopie der lokalen Datenbank, und räumt am
Ende auf. Kein Key, keine Kosten.

```bash
npm run e2e:alle
```

| Suite | Server | Prüft vor allem |
|---|---|---|
| Oberfläche | `AI_PROVIDER=gemini` ohne Key | alle Seiten, Formulare, 320 bis 390 px, Meldung bei fehlendem Key |
| Gesprächsweg | `AI_PROVIDER=fake` | Training ohne KI, Rückfragen, Feedback, Replay |
| Zugangsschutz | eigene Server | Zugangscode, geschlossene App |
| Betrieb und Störungen | eigene Server | Aussetzer, Tagesgrenze, Sperre nach falschen Codes |
| Barrierefreiheit | `AI_PROVIDER=fake` | axe-core nach WCAG 2.2 AA, Feldränder, Pflichtfelder, Fokus, alle Seiten neu geladen |

Erwartet: Exitcode 0 und unter `=== Ergebnis` fünfmal `ok`. Ein einzelner
Fehlschlag gilt, auch wenn er beim zweiten Lauf verschwindet: Ursache suchen.

## 6. Einzelne Suite

Nur zum Eingrenzen. `npm start` in einem Terminal, mit dem passenden
`AI_PROVIDER` in `.dev.vars`, dann im zweiten `npm run e2e` (ohne Key) oder
`npm run e2e:gespraech` (mit `AI_PROVIDER=fake`). `npm run dev` zählt nicht als
Test, es läuft in Node und verhält sich an einigen Stellen anders.

## 7. Seiten, 360 px und Desktop

Die Suite Barrierefreiheit prüft diese Punkte bei 1280 und 360 px. Von Hand nur,
wenn eine neue Seite dazukommt, die dort noch nicht in `SEITEN` steht:

1. Jede Seite direkt aufrufen und neu laden: `/`, `/train`,
   `/train?welt=dating_social`, `/event`, `/missions`, `/reflect`, `/daten`,
   `/personas`. `/login` prüfen, wenn `APP_ACCESS_CODE` gesetzt ist.
2. Bei 360 px Breite und bei Desktopbreite (etwa 1280 px): kein horizontaler
   Überlauf, Layout bleibt bedienbar.
3. Keine Konsolenfehler auf diesen Seiten.
4. Sichtbare Texte ohne Gedankenstriche.

## 8. Geheimnisse und echte Daten

Im Diff und im Arbeitsbaum prüfen:

- keine `.env`, keine API-Keys, keine Zugangscodes, keine Datenbank-URLs mit
  echten Zugangsdaten
- keine echten Kundennamen, keine echten Gesprächsinhalte
- nur Platzhalter und Fake-Testdaten

## 9. Was dieser Skill nicht ersetzt

- `npm run smoke` gegen ein echtes Modell. Das bleibt das Go/No-Go und kostet
  Geld.
- Ein echtes Handy und ein Screenreader. Geprüft wird Chromium in Handygröße
  und auf Desktopbreite.

## 10. Nachweis im PR

Kurz schreiben:

- welche Befehle liefen
- was grün war, mit Zahlen wo die Suite sie ausgibt
- was offen blieb, zum Beispiel fehlender Key, kein echtes Handy, Rauchtest
  nicht gelaufen
