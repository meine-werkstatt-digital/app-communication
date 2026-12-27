---
name: verify
description: Prüft app-communication vor einem Pull Request. Typprüfung, Wissensbasis, Unit-Tests, Build, beide Browsersuiten, 360 px und Desktop, Fake-Anbieter, keine echten Keys.
---

# verify

Vor jedem Pull Request ausführen. Ergebnis kurz in den PR schreiben: was
geprüft, was grün, was offen.

Grenzen: 0 EUR, keine echten API-Keys, keine Kundendaten. `AI_PROVIDER=fake`
für den Gesprächsweg. `npm run smoke` gegen einen echten Key nicht starten.
`SMOKE_ALLOW_FAKE=1 npm run smoke` nur, wenn der Auftrag den Rauchtest nennt.

Voraussetzung: Node 22, Postgres, `DATABASE_URL`. Chromium für die
Browsersuiten: `npx playwright install chromium`.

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
```

## 3. Datenbank und Konfiguration

```bash
npm run seed
```

Mit Fake-Anbieter muss `npm run check` genau einen Punkt melden, den Fake.
Mehr heißt: Datenbank oder Wissensbasis sind kaputt. Weniger heißt: der Fake
wird nicht mehr als Fehler gemeldet.

```bash
AI_PROVIDER=fake npm run check
```

Erwartet: Exitcode ungleich 0, Zeile `FEHLT AI_PROVIDER`, danach
`1 Punkt offen`.

`npm run preflight` nur vor einem Deployment, nicht als Ersatz für diesen
Skill.

## 4. Build

```bash
npm run build
```

## 5. Browsersuite ohne Key

Eigener Server. `AI_PROVIDER=gemini` ohne Key, damit die Meldung bei fehlendem
Key geprüft wird. Es wird kein Modell aufgerufen. Standardport der Suite ist
3100.

```bash
AI_PROVIDER=gemini PORT=3100 npx next start
```

In einem zweiten Terminal, sobald der Server antwortet:

```bash
E2E_BASE_URL=http://localhost:3100 npm run e2e
```

Die Suite räumt ihre Daten am Ende ab. Sie prüft unter anderem 360 px und
390 px über `tests/mobil.mjs`.

## 6. Gesprächsweg mit Fake-KI

Anderer Server, anderer Port. Dieser Weg braucht einen Anbieter, der
antwortet, ohne Key und ohne Kosten.

```bash
AI_PROVIDER=fake PORT=3101 npx next start
```

```bash
E2E_BASE_URL=http://localhost:3101 npm run e2e:gespraech
```

Vorher prüfen, dass `/api/health` den Anbieter `fake` meldet. Die Suite bricht
sonst ab.

## 7. Seiten, 360 px und Desktop

Beide Browsersuiten decken den Kern ab. Zusätzlich im Browser, gegen den
Fake-Server:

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
