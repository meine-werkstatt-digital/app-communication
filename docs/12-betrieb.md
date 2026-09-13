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

`GEMINI_API_KEY` in `.env`, dazu `AI_PROVIDER=gemini`. Ohne Key laufen
Missionen, Kalibrierung, Reflexion und die Event-Vorbereitung. Simulation und
Feedback nicht.

Das Google-Cloud-Projekt hinter dem Key muss auf **Paid Tier** stehen. Auf der
kostenlosen Stufe dürfen Eingaben zur Produktverbesserung verwendet werden, und
diese App speichert Dating-Reflexionen und Geschäftskontakte.

Für Anthropic statt Gemini: `AI_PROVIDER=anthropic` und `ANTHROPIC_API_KEY`.

```bash
npm run check
```

prüft die Verbindung, die Wissensbasis, den Zugangscode und schlägt die
eingestellten Modellnamen beim Anbieter nach. Der letzte Punkt ist nicht
kosmetisch: Modelle werden abgeschaltet, und ohne diese Prüfung fällt es erst
mitten im Gespräch auf.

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

## 5. Deployment

**Noch nicht durchgeführt.** Der Build läuft, das Deployment selbst steht aus.

**Wichtig zur Arbeitsteilung:** Supabase hostet die Datenbank, nicht die App.
Next.js braucht einen eigenen Host. Beides zusammen ist der übliche Aufbau.

Vorschlag Vercel:
1. Repository verbinden, Branch wählen
2. Function Region auf `fra1` (Frankfurt) stellen
3. `DATABASE_URL`, `GEMINI_API_KEY`, `APP_ACCESS_CODE` als Umgebungsvariablen
4. Deployen, danach einmal `npm run seed` gegen dieselbe Datenbank

Für die Simulation ist eine Function-Laufzeit von mindestens 60 Sekunden nötig,
für die Bewertung mehr. Beide Routen setzen `maxDuration` bereits.

## 6. Spracheingabe

Im Gespräch lässt sich auf "Sprechen statt tippen" umschalten. Das läuft über
die Web Speech API des Browsers, ohne zusätzlichen Dienst und ohne Kosten. Es
funktioniert in Chrome und Edge, in Firefox und Safari nicht. Dort bleibt die
Texteingabe.

**Wichtig:** Chrome schickt die Aufnahme zur Erkennung an einen Dienst des
Browserherstellers. Für eine App mit persönlichen Gesprächen ist das eine
bewusste Entscheidung. Die Funktion ist standardmäßig aus.

Ausgewertet werden Sprechtempo und Füllwörter aus dem erkannten Text. Audio
wird nirgends gespeichert.

## 7. Datenschutz, offene Punkte

- **Supabase ist eine US-Gesellschaft.** Die Region Frankfurt löst die Frage
  des Speicherorts, nicht die des Zugriffs: ein US-Unternehmen kann unter dem
  CLOUD Act zur Herausgabe verpflichtet werden, auch für Daten in Frankfurt.
  Für diese App mit Dating-Reflexionen und Geschäftskontakten ist das eine
  bewusste Abwägung. Alternativen wären ein europäischer Postgres-Anbieter oder
  eine eigene Instanz.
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

## 8. Prüfung vor jedem Commit

```bash
npx tsc --noEmit
npm test                      # 119 Unit-Tests
python3 knowledge/validate.py
npm run build
npm start &                   # dann:
npm run e2e                   # 28 Browsertests
```
