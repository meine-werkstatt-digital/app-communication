# Betrieb

Wie die App in Betrieb geht. Alles hier ist geprüft, außer den beiden
ausdrücklich markierten Punkten.

## 1. Datenbank

Postgres in einer EU-Region. Geprüft wurde gegen Postgres 16.

**Neon** (empfohlen, kostenloser Tarif reicht für einen Nutzer):
1. Projekt anlegen, Region **Europe (Frankfurt)**
2. Verbindungszeichenfolge kopieren
3. In `.env` als `DATABASE_URL` eintragen

**Supabase** geht genauso, Region Frankfurt.

Danach:

```bash
npm run seed
```

Das legt das Schema über den Migrator an und spielt `knowledge/` ein. Der
Befehl ist idempotent und lässt Nutzerdaten unangetastet.

## 2. API-Key

`ANTHROPIC_API_KEY` in `.env`. Ohne ihn laufen Missionen, Kalibrierung,
Reflexion und die Event-Vorbereitung. Simulation und Feedback nicht.

**Vor dem ersten echten Einsatz:**

```bash
npm run smoke
```

Führt ein kurzes Gespräch gegen die Persona "Dachdecker, ausgelastet" und
bewertet es. Drei Dinge sind dabei zu prüfen:

1. Fällt der verdeckte Zustand über die Züge? Wenn nicht, ist die Simulation zu
   nett und das Training wertlos.
2. Steht jedes Feedback-Zitat wörtlich im Transkript? Das Skript prüft es und
   warnt.
3. Beendet die Figur das Gespräch, wenn Interesse und Geduld fallen?

## 3. Zugangscode

`APP_ACCESS_CODE` setzen. Im Browser landet nur der SHA-256-Hash, nicht der
Code. Leerer Wert schaltet den Schutz ab, was nur lokal sinnvoll ist.

## 4. Deployment

**Noch nicht durchgeführt.** Der Build läuft, das Deployment selbst steht aus.

Vorschlag Vercel:
1. Repository verbinden, Branch wählen
2. Function Region auf `fra1` (Frankfurt) stellen
3. `DATABASE_URL`, `ANTHROPIC_API_KEY`, `APP_ACCESS_CODE` als Umgebungsvariablen
4. Deployen, danach einmal `npm run seed` gegen dieselbe Datenbank

Für die Simulation ist eine Function-Laufzeit von mindestens 60 Sekunden nötig,
für die Bewertung mehr. Beide Routen setzen `maxDuration` bereits.

## 5. Spracheingabe

Im Gespräch lässt sich auf "Sprechen statt tippen" umschalten. Das läuft über
die Web Speech API des Browsers, ohne zusätzlichen Dienst und ohne Kosten. Es
funktioniert in Chrome und Edge, in Firefox und Safari nicht. Dort bleibt die
Texteingabe.

**Wichtig:** Chrome schickt die Aufnahme zur Erkennung an einen Dienst des
Browserherstellers. Für eine App mit persönlichen Gesprächen ist das eine
bewusste Entscheidung. Die Funktion ist standardmäßig aus.

Ausgewertet werden Sprechtempo und Füllwörter aus dem erkannten Text. Audio
wird nirgends gespeichert.

## 6. Datenschutz, offene Punkte

- **Ungeprüft: die AVV-Lage beim AI-Anbieter.** Gesprächsinhalte und
  Reflexionen gehen dorthin. Das ist vor dem Produktivbetrieb zu klären. Die
  Entscheidung liegt beim Nutzer als Verantwortlichem.
- **Gebaut:** Export als JSON, Löschung von Rohtranskripten älter als 90 Tage,
  vollständiges Löschen aller eigenen Daten. Alles unter `/daten`. Das Löschen
  verlangt ein getipptes Bestätigungswort und lässt die Wissensbasis stehen.
- Noch nicht gebaut: automatische Löschung nach Frist ohne Zutun. Aktuell ist
  es ein Knopf, kein Zeitplan.
- Server Actions prüfen keine Eigentümerschaft. Bei einem Nutzer unkritisch,
  vor jeder Mehrbenutzernutzung nachzuholen.

## 7. Prüfung vor jedem Commit

```bash
npx tsc --noEmit
npm test                      # 119 Unit-Tests
python3 knowledge/validate.py
npm run build
npm start &                   # dann:
npm run e2e                   # 26 Browsertests
```
