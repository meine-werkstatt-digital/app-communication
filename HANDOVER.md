# Übergabe an den Entwickler

Alles, was zum Deployment gebraucht wird. Stand: die App ist fertig gebaut und
getestet, das Deployment selbst steht noch aus.

---

## Das Wichtigste zuerst

**Supabase hostet die Datenbank, nicht die Anwendung.**

Das ist die häufigste Fehlannahme bei diesem Aufbau. Supabase liefert Postgres,
Auth und Storage. Diese App ist eine Next.js-Anwendung mit Server-Logik und
braucht zusätzlich einen eigenen Host.

```
Supabase   ->  Postgres, Region Frankfurt
Vercel     ->  die Next.js-Anwendung
             (oder ein Container auf Railway, Fly, Coolify, Hetzner)
```

Die App nutzt von Supabase ausschließlich Postgres über eine normale
Verbindungszeichenfolge. Kein Supabase-SDK, kein Supabase-Auth, keine
Row-Level-Security-Policies. Der Anbieter ist damit jederzeit austauschbar.

---

## Was gebraucht wird

| | |
|---|---|
| Node | 22 oder neuer |
| Datenbank | Postgres 16, Region Frankfurt |
| AI | Google-Gemini-Key (Alternative: Anthropic) |
| Host | Vercel oder ein Container-Host |

---

## Schritt 1: Datenbank

Supabase-Projekt anlegen, **Region Europe (Frankfurt), eu-central-1**.

Dann unter `Project Settings` → `Database` → `Connection string`. Dort stehen
drei Varianten, und die Wahl ist nicht beliebig:

| Variante | Port | Wofür |
|---|---|---|
| **Transaction pooler** | 6543 | die laufende App auf Vercel oder anderen serverlosen Hosts |
| **Session pooler** | 5432 | die laufende App auf einem Server mit fester Laufzeit, **und für `npm run seed`** |
| **Direct connection** | 5432 | nur über IPv6 erreichbar, außer der IPv4-Zusatz ist gebucht |

**Falle, die schon eingebaut abgefangen ist:** Der Transaction Pooler verträgt
keine Prepared Statements. Wer das nicht abschaltet, bekommt sporadische Fehler,
die erst unter Last auftreten. Die App erkennt den Pooler an der URL und schaltet
sie automatisch ab, siehe `src/lib/connection.ts`.

**Falle, die nicht abgefangen werden kann:** `npm run seed` legt Tabellen an.
Das geht über den Transaction Pooler nicht zuverlässig. Zum Einspielen bitte den
**Session Pooler oder die direkte Verbindung** verwenden, danach für den Betrieb
auf den Transaction Pooler wechseln.

---

## Schritt 2: Schema und Inhalte einspielen

Lokal, einmalig, mit der Session-Pooler-URL:

```bash
git clone <repo> && cd app-communication
npm ci
cp .env.example .env      # DATABASE_URL eintragen
npm run seed
```

Das legt über den Drizzle-Migrator alle Tabellen an und spielt die Wissensbasis
aus `knowledge/` ein: 26 Szenarien in zwei Welten, 21 Skills, 17 Personas,
19 Missionsvorlagen, 10 Aufwärmübungen, 25 Quellen, 28 Prinzipien.

Der Befehl ist idempotent. Ein zweiter Lauf überschreibt die Wissensbasis und
lässt Nutzerdaten unangetastet.

Prüfen:

```bash
npm run check
```

Gibt in Klartext aus, was steht und was fehlt.

---

## Schritt 3: Umgebungsvariablen

| Variable | Pflicht | Wirkung wenn leer |
|---|---|---|
| `DATABASE_URL` | ja | App startet nicht |
| `GEMINI_API_KEY` | ja | Missionen, Kalibrierung, Reflexion und Veranstaltungsvorbereitung laufen. Simulation und Feedback melden verständlich, dass der Key fehlt |
| `APP_ACCESS_CODE` | ja | **die App wäre öffentlich erreichbar** |
| `AI_PROVIDER` | nein | `gemini`, wenn ein Gemini-Key da ist |
| `MODEL_SIMULATION` | nein | Standard des Anbieters |
| `MODEL_EVALUATION` | nein | Standard des Anbieters |
| `CRON_SECRET` | empfohlen | Die Aufbewahrungsfrist läuft nicht automatisch, nur auf Knopfdruck unter `/daten` |
| `RETENTION_DAYS` | nein | 90 Tage |

Für Anthropic statt Gemini: `AI_PROVIDER=anthropic` und `ANTHROPIC_API_KEY`
setzen. Sonst ändert sich nichts, beide laufen über dieselbe Schnittstelle in
`src/engine/providers/`. Details in `GEMINI-UMSTELLUNG.md`.

Zum Zugangscode: im Browser landet nur sein SHA-256-Hash, nicht der Code selbst.
Vergleich in konstanter Zeit. Das ist kein Ersatz für eine Authentifizierung,
sondern ein Riegel für eine Einzelnutzer-App.

---

## Schritt 4a: Deployment auf Vercel

1. Repository verbinden, Branch `claude/communication-skills-app-d6739w`
2. Die drei Pflicht-Umgebungsvariablen setzen
3. Deployen

`vercel.json` liegt bereit: Region `fra1` (Frankfurt), 60 Sekunden Laufzeit für
beide Modellrouten, und der tägliche Aufbewahrungslauf um 4 Uhr.

Zu den 60 Sekunden: die Bewertung wartet nicht mehr in der Anfrage, sie läuft
als Auftrag im Hintergrund und die Seite fragt den Stand ab (E40). Deshalb
reicht jetzt die Laufzeit, die auch kleine Tarife erlauben. Vorher waren 300
Sekunden nötig.

Für den Betrieb auf Vercel die **Transaction-Pooler-URL** eintragen.

## Schritt 4b: Deployment als Container

`Dockerfile` liegt bereit, dreistufig, Endabbild auf Node 22 Alpine mit
unprivilegiertem Benutzer.

```bash
docker build -t kommunikationstraining .
docker run -p 3000:3000 \
  -e DATABASE_URL=... \
  -e GEMINI_API_KEY=... \
  -e APP_ACCESS_CODE=... \
  kommunikationstraining
```

Der Build braucht keine Datenbank, alle Seiten sind dynamisch. Für diesen Weg
die **Session-Pooler-URL** verwenden, der Prozess läuft dauerhaft.

Der eigenständige Server unter `.next/standalone/server.js` ist getestet und
startet ohne weitere Abhängigkeiten.

---

## Schritt 5: Nach dem Deployment prüfen

**Health-Endpunkt.** Anmelden, dann `/api/health` aufrufen. Liefert in einem
Aufruf: Datenbankverbindung mit Antwortzeit und erkannter Verbindungsart, Stand
der Wissensbasis, ob der API-Key da ist, ob der Zugangsschutz aktiv ist. Status
200 wenn alles steht, sonst 503. Zugangsdaten stehen nicht drin, die
Datenbank-URL ist gekürzt.

**Rauchtest.** Einmalig, kostet ein paar Cent API-Nutzung:

```bash
npm run smoke
```

Führt ein kurzes Gespräch gegen eine Persona, zeigt nach jedem Zug den verdeckten
Zustand der Figur, bewertet das Gespräch und prüft, ob jeder Feedback-Beleg
wörtlich im Transkript steht.

**Das ist der wichtigste Test des ganzen Projekts,** weil er als Einziger die
beiden Modellpfade anfasst. Drei Dinge sind dabei zu beobachten:

1. Fällt der verdeckte Zustand über die Züge? Wenn Interesse und Geduld nicht
   sinken, ist die Simulation zu nett und das Training wertlos.
2. Steht jedes Zitat wörtlich im Transkript? Das Skript prüft es und warnt.
3. Beendet die Figur das Gespräch, wenn sie soll?

---

## Schritt 6: Als App auf dem Handy

Zielgerät ist **Android**. Die App in Chrome aufrufen, im Menü auf
"App installieren" oder "Zum Startbildschirm hinzufügen".

Danach liegt sie als Symbol auf dem Startbildschirm, startet ohne Browserleiste
und hat beim langen Antippen Verknüpfungen zu Training, Mission und Reflexion.

Voraussetzung ist HTTPS, also eine echte Adresse. Vorhanden sind: Manifest mit
Vollbildmodus, Icons in 192 und 512 Pixeln plus maskierbare Fassung (ohne die
schneidet Android das Symbol zu), Service Worker und eine verständliche Seite
statt des Browser-Dinosauriers bei fehlender Verbindung.

Kein App Store, keine native Hülle, keine zweite Codebasis.

---

## Betrieb

**Wissensbasis ändern:** Die YAML-Dateien in `knowledge/` bearbeiten, dann

```bash
python3 knowledge/validate.py   # prüft alle Querverweise und Regeln
npm run seed                    # spielt ein
```

IDs in den YAML-Dateien sind ASCII und dürfen sich nie ändern, sie werden
referenziert. Inhalte sind Deutsch mit echten Umlauten.

**Schema ändern:** `src/db/schema.ts` anpassen, dann `npm run db:generate`,
dann `npm run seed`. Der Migrator führt Buch, was schon angewandt wurde.

**Vor jedem Commit:**

```bash
npx tsc --noEmit
npm test                        # 182 Unit-Tests
python3 knowledge/validate.py
npm run build

# Server ohne API-Key starten, dann:
npm run e2e                     # 29 Browsertests

# Server mit AI_PROVIDER=fake starten, dann:
npm run e2e:gespraech           # 12 Tests, der ganze Gesprächsweg
```

Die beiden Browsersuiten brauchen verschiedene Server. `e2e` prüft unter
anderem, dass ein fehlender Key verständlich gemeldet wird. `e2e:gespraech`
braucht einen Anbieter, der antwortet, ruft dabei aber kein Modell auf und
kostet nichts (E42). Beide räumen ihre Testdaten am Ende ab.

Für beide wird Chromium gebraucht: `npx playwright install chromium`.

---

## Was der Code ist

```
app/                 Seiten und API-Routen (Next.js 15, App Router)
src/db/              Schema und Verbindung (Drizzle, Postgres)
src/engine/          Simulation, Bewertung, Kennzahlen, Prompts
src/lib/             Server Actions, Auswahllogik, Auswertungen
knowledge/           Kuratierte Wissensbasis als YAML
docs/                Produktvision, Research, Entscheidungen, Architektur
tests/e2e.mjs        Browserdurchlauf ohne Modell
tests/e2e-gespraech.mjs  Der Gesprächsweg, mit AI_PROVIDER=fake
scripts/             seed, check, smoke
```

Drei Modellaufrufe, klar getrennt:

| Aufruf | Wann | Besonderheit |
|---|---|---|
| Simulation | pro Gesprächszug, gestreamt | Die Figur führt einen verdeckten Zustand mit, der fallen kann und das Gespräch beenden darf |
| Bewertung | einmal am Ende, auf Knopfdruck | Läuft als Auftrag im Hintergrund, die Seite fragt den Stand ab (E40). Strukturierte Ausgabe gegen ein Zod-Schema. Das wörtliche Belegzitat ist Pflichtfeld auf Schemaebene und wird zusätzlich gegen das Transkript geprüft |
| Coach | noch nicht gebaut | |

Vier Kennzahlen werden ohne Modell aus dem Transkript gerechnet:
Anschlussfragen, Boomerasking, Redeanteil, Selbstoffenbarung. Szenarienvorschlag
und Veranstaltungsvorbereitung laufen ebenfalls ohne API.

Abhängigkeiten: Next, React, Drizzle, postgres, Google-GenAI-SDK, Anthropic SDK,
yaml, zod. Kein
UI-Framework, kein LangChain, kein Supabase-SDK.

---

## Was offen ist

Ehrlich, damit niemand überrascht wird:

1. **Simulation und Bewertung sind nie gegen die echte API gelaufen.** In der
   Entwicklungsumgebung gab es keinen Key. `npm run smoke` holt das nach, siehe
   Schritt 5. Das ist das größte verbleibende Risiko.
2. **Die AVV-Lage beim AI-Anbieter ist ungeprüft.** Gesprächsinhalte und
   Reflexionen gehen dorthin. Vor dem Produktivbetrieb zu klären.
3. **Supabase ist eine US-Gesellschaft.** Die Region Frankfurt löst die Frage des
   Speicherorts, nicht die des Zugriffs. Für eine App mit Dating-Reflexionen und
   Geschäftskontakten ist das eine bewusste Abwägung.
4. **Der kostenlose Supabase-Tarif pausiert Projekte nach sieben Tagen ohne
   Zugriff.** Bei täglicher Nutzung unkritisch, nach einer Urlaubswoche nicht.
5. **Automatische Löschung nach Frist ist ein Knopf, kein Zeitplan.** Unter
   `/daten` liegen Export, Löschung alter Gesprächsverläufe und vollständiges
   Löschen, alles manuell ausgelöst.
6. **Server Actions prüfen keine Eigentümerschaft an Datensätzen.** Bei einem
   Nutzer unkritisch, vor jeder Mehrbenutzernutzung nachzuholen.
7. **Acht von siebzehn Personas beruhen auf Annahmen** über den
   Handwerksmarkt, nicht auf Recherche. Sie tragen `assumption: true` in
   `knowledge/personas.yaml`.

---

## Wo was nachzulesen ist

| Datei | Inhalt |
|---|---|
| `CLAUDE.md` | Kurzfassung plus die acht Regeln, die nicht verhandelbar sind |
| `docs/01-entscheidungen.md` | 32 Entscheidungen mit Begründung und verworfenen Alternativen |
| `docs/07-architektur.md` | Aufbau und AI-Architektur |
| `docs/08-datenmodell.md` | Schema mit Begründung je Feld |
| `docs/12-betrieb.md` | Betrieb, Datenschutz, Prüfliste |

Wer etwas ändert, das gegen eine der Regeln in `CLAUDE.md` verstößt, sollte
vorher `docs/01-entscheidungen.md` lesen. Die Regeln sind nicht Geschmackssache,
sie stammen aus der Evidenzlage in `docs/04-evidence-map.md`.
