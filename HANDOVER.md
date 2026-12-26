# Benutzerhandbuch

Alles, was du brauchst, um die App online zu bringen, auf dem iPhone zu prüfen und damit zu
trainieren. Vorkenntnisse sind nicht nötig.

| Teil | Was du danach hast | Aufwand |
|---|---|---|
| [A. Cloudflare](#a-cloudflare-app-online-bringen) | Die App läuft unter deiner eigenen Adresse | einmal rund 20 Minuten |
| [B. Rückfragen an die KI](#b-rückfragen-an-die-ki-freiwillig), freiwillig | Du kannst im Training die KI etwas fragen | einmal rund 10 Minuten |
| [C. iPhone-Test](#c-iphone-test) | Du weißt, ob alles auf deinem Handy geht | einmal rund 10 Minuten |
| [D. Trainieren](#d-so-trainierst-du) | Der tägliche Ablauf | 15 Minuten am Tag |
| [E. Betrieb](#e-betrieb) | Update, Zugangscode, Daten | bei Bedarf |
| [F. Wenn etwas nicht geht](#f-wenn-etwas-nicht-geht) | Meldungen und Lösungen | bei Bedarf |

Die Zeiten sind geschätzt. **Das Training läuft komplett ohne KI**, Teil B kannst du also
überspringen.

**Stand 26.12.2026:** gebaut und in Cloudflares Laufzeit auf dem eigenen Rechner getestet.
Ein echtes Cloudflare-Konto, ein echter Google-Key in der App und ein echtes iPhone waren
dabei nicht im Spiel. Diese ersten Male machst du mit diesem Handbuch.

### Neu seit dem 26.12.2026

- **Das Training ist umgebaut.** Du wählst je Schritt eine von drei bis vier Antworten. Die
  Figur reagiert sofort, und du liest, warum die Antwort wirkt oder nicht. Kein Warten, kein
  KI-Verbrauch, läuft auch bei Funklöchern weiter. Alle 26 Szenarien und 17 Figuren sind dabei.
- **Die KI antwortet nur, wenn du sie fragst.** Unter jedem Schritt steht "Rückfrage an die KI".
- **Weggefallen:** freies Tippen und Sprechen mit der KI, und Anthropic als Anbieter.
- **Alte Gespräche** bleiben lesbar, lassen sich aber nicht fortsetzen.
- **Update:** wie in Teil E. `npm run deploy` ergänzt die Datenbank, deine Daten bleiben.
  `AI_PROVIDER`, `MODEL_SIMULATION`, `MODEL_EVALUATION` und `ANTHROPIC_API_KEY` brauchst du
  nicht mehr. Steht `AI_PROVIDER` bei Cloudflare noch auf `fake`, lösche es:
  `npx wrangler secret delete AI_PROVIDER`.

---

## Was es kostet

| Baustein | Kosten |
|---|---|
| Hosting und Datenbank bei Cloudflare, kostenloser Tarif | 0 EUR |
| Training, Feedback, Missionen, Reflexion, Event-Vorbereitung | 0 EUR, laufen ohne KI |
| Rückfragen an Google Gemini, Free Tier | 0 EUR, dafür darf Google die Texte verwenden |

**So bleibt es bei 0 EUR:** bei Cloudflare keinen bezahlten Tarif buchen (dort heißt er
"Workers Paid") und bei Google für das Projekt keine Abrechnung einschalten. Ist eine
kostenlose Grenze erreicht, hört die App bis zum nächsten Tag auf, statt Geld zu kosten.

Cloudflare erlaubt kostenlos rund 100.000 Aufrufe am Tag und 5 GB Speicher, weit mehr, als
eine Person braucht. Tarife ändern sich und sind hier nicht neu nachgesehen. Bitte vor dem
Start einmal bei beiden Anbietern prüfen.

---

## A. Cloudflare: App online bringen

### A1. Vorbereiten, nur beim ersten Mal

1. **Node.js installieren.** Auf [nodejs.org](https://nodejs.org) Version 22 (mindestens
   22.19) herunterladen und installieren.
2. **Cloudflare-Konto anlegen.** Auf
   [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) mit E-Mail und
   Passwort. Dann die Bestätigungsmail öffnen und den Link anklicken, sonst scheitert später
   das Veröffentlichen. Eine eigene Domain oder eine Kreditkarte brauchst du nicht.
3. **Projekt herunterladen.** Auf der GitHub-Seite des Projekts "Code", dann "Download ZIP",
   entpacken.
4. **Terminal im Projektordner öffnen.**
   - Mac: "Terminal" öffnen, `cd ` tippen (mit Leerzeichen), den Projektordner ins Fenster
     ziehen, Enter.
   - Windows: den Ordner im Explorer öffnen, oben in die Adresszeile `cmd` tippen, Enter.
     Unter Windows ist das Veröffentlichen nicht getestet.
5. **Prüfen, ob Node da ist:**

```bash
node --version
```

Es muss `v22.19` oder höher dastehen.

### A2. Veröffentlichen

Drei Befehle, nacheinander. Jeder ist fertig, wenn wieder eine leere Eingabezeile erscheint.

**1. Bausteine laden** (Warnungen sind normal, Zeilen mit `npm error` nicht)

```bash
npm ci
```

**2. Bei Cloudflare anmelden.** Der Browser geht auf, dort auf "Allow" klicken.

```bash
npx wrangler login
```

**3. Veröffentlichen**

```bash
npm run deploy
```

Das legt die Datenbank in der EU an, spielt die Inhalte ein und stellt die App online. Du
siehst fünf Schritte und wirst höchstens zweimal etwas gefragt:

- **Beim allerersten Mal nach einem Namen für deine Adresse.** Mit `y` bestätigen und einen
  Namen eingeben, zum Beispiel deinen Firmennamen. Er steht danach in der Adresse und ist
  öffentlich.
- **Nach deinem Zugangscode.** Denk dir einen aus, mindestens 16 Zeichen, am einfachsten vier
  zufällige Wörter. Beim Tippen siehst du nichts oder nur Sterne. Schreib ihn in deinen
  Passwortmanager, nachlesen lässt er sich später nicht.

Am Ende steht "Fertig". Deine Adresse steht bei Schritt 4 und endet auf `workers.dev`.

Bricht es ab, steht der Grund in der letzten Zeile. Beheben und `npm run deploy` wiederholen.
Das ist gefahrlos, es legt nur an, was fehlt.

In `wrangler.jsonc` steht danach die Kennung deiner Datenbank. Sie ist kein Geheimnis und
gehört mit ins Repository. Geht sie verloren, trägt der nächste Lauf sie wieder ein.

### Nach dem ersten Mal

| Schritt | So muss es sein |
|---|---|
| 1. Adresse in einem privaten Browserfenster öffnen | Die Seite fragt nach dem Zugangscode. **Tut sie das nicht, bitte nicht weitermachen und melden** |
| 2. Code eingeben | Die Seite "Heute" erscheint |
| 3. Oben jede Seite öffnen: Heute, Training, Event, Missionen, Reflexion, Daten | Jede lädt ohne Fehler |
| 4. Ein Training spielen, danach unter Missionen eine anlegen, Seite neu laden | Beides ist noch da |
| 5. An die Adresse `/api/health` anhängen | Ganz vorn steht `"ok":true` |
| 6. Am nächsten Tag: im Cloudflare-Dashboard den Worker `kommunikationstraining` öffnen, dort die Logs, nach `[aufbewahrung]` suchen | Ein Eintrag von der Nacht. Dann läuft das tägliche Löschen alter Gespräche |

---

## B. Rückfragen an die KI, freiwillig

Damit kannst du im Training fragen: "Was könnte ich hier sagen?" oder "Warum funktioniert
diese Formulierung?". Ohne Key fehlt nur das.

### B1. Was du wissen solltest

- **Im kostenlosen Tarif darf Google deine Texte verwenden**, auch mit Prüfung durch Menschen.
  Es gehen nur deine Frage und das vorbereitete Gespräch dorthin, keine Reflexionen und keine
  Missionen. Schreib trotzdem keine Namen und nichts Vertrauliches in die Frage.
- Die Angaben zum Tarif sind nicht neu geprüft, maßgeblich sind die aktuellen Bedingungen von
  Google, auch für die EU.
- Die App stellt höchstens 50 Rückfragen am Tag.

### B2. Key anlegen

Die Seite von Google kann inzwischen anders aussehen, der Weg bleibt derselbe.

1. [aistudio.google.com/apikey](https://aistudio.google.com/apikey) öffnen und mit deinem
   Google-Konto anmelden.
2. "API-Schlüssel erstellen" wählen ("Create API key").
3. Dabei ein **neues Projekt** anlegen, zum Beispiel "Kommunikationstraining". Sonst teilt sich
   die App die Grenzen mit deinen anderen Automatisierungen.
4. **Keine Abrechnung einrichten**, dann bleibt es bei 0 EUR. In der Liste der Schlüssel sollte
   beim Projekt der kostenlose Tarif stehen ("Free").
5. Den Schlüssel kopieren. Er ist wie ein Passwort: nicht verschicken.

### B3. Key in die App eintragen

```bash
npx wrangler secret put GEMINI_API_KEY
```

Schlüssel einfügen, Enter. Er liegt verschlüsselt bei Cloudflare und gilt sofort.

**Prüfen:** Ein Training starten, "Rückfrage an die KI" aufklappen und eine Frage antippen.
Nach wenigen Sekunden steht die Antwort da.

### B4. Anderes Modell

Voreingestellt ist `gemini-3.5-flash-lite`, nach deinem Benchmark (0,8 Sekunden).
Ein anderes geht ohne Änderung am Code:

```bash
npx wrangler secret put GEMINI_MODEL
```

Zurück zum Standard:

```bash
npx wrangler secret delete GEMINI_MODEL
```

### B5. Vorher auf dem Rechner prüfen, wenn du magst

`.dev.vars.example` nach `.dev.vars` kopieren, dort `GEMINI_API_KEY=` ausfüllen, dann:

```bash
npm run check
```

```bash
npm run smoke
```

`check` sagt, ob Key und Modell gelten. `smoke` stellt drei Fragen und zeigt Antworten und
Antwortzeit. Lies die Antworten selbst: Passen sie, und rät die KI nach einem Nein nicht zum
Nachhaken?

---

## C. iPhone-Test

Bisher geprüft ist nur die Technik von Safari auf einem Rechner, und die vor dem Umbau. Ob
alles gut unter den Daumen passt, zeigt erst dein Gerät.

### C1. Auf den Home-Bildschirm

1. Deine Adresse in **Safari** öffnen und den Zugangscode eingeben.
2. Unten auf "Teilen" tippen (Quadrat mit Pfeil), dann "Zum Home-Bildschirm", dann
   "Hinzufügen".
3. Die App über das neue Symbol öffnen. Fragt sie noch einmal nach dem Code, gib ihn ein. Das
   iPhone trennt die App vom Browser, das ist normal.

### C2. Acht Prüfungen

Alles in der App vom Home-Bildschirm. Unter "Training" ein Szenario starten.

| | Tun | So muss es sein |
|---|---|---|
| 1 | App öffnen, durch alle Seiten tippen | Keine Leiste von Safari, nichts ragt seitlich heraus, oben und unten ist nichts verdeckt |
| 2 | Eine Antwort antippen | Sofort erscheinen die Reaktion der Figur und die Erklärung, ohne Warten. Deine Antwort ist im Bild |
| 3 | "Weiter" bis zum Ende, dann "Feedback ansehen" | Das Feedback steht sofort da, mit deinen gewählten Antworten als Zitat |
| 4 | "Diese Stelle neu spielen" | Du bist wieder an der Stelle. Am Ende siehst du vorher und jetzt |
| 5 | Flugmodus an, ein Gespräch zu Ende spielen, Flugmodus aus | Es läuft weiter, mit dem Hinweis "Noch nicht gespeichert". Danach verschwindet er von selbst |
| 6 | Mitten im Gespräch in eine andere App wechseln, zurück | Es geht an derselben Stelle weiter |
| 7 | "Die Figur vorlesen lassen" einschalten, Ton an | Du hörst sofort "Vorlesen ist an", danach jede Reaktion |
| 8 | Nur mit Key: "Rückfrage an die KI" öffnen, eigene Frage tippen, abschicken | Die Seite zoomt nicht, die Tastatur verdeckt nichts, die Antwort erscheint darunter |

**Kein Fehler ist:** Der Schalter zum Vorlesen fehlt. Dann hat das iPhone keine deutsche Stimme
geladen. In den Einstellungen unter Bedienungshilfen bei den gesprochenen Inhalten eine laden.

**Etwas anderes geht schief?** Notiere Nummer, iPhone-Modell, iOS-Version (Einstellungen,
Allgemein, Info) und was du gesehen hast, am besten mit Bildschirmfoto.

**Android:** Adresse in Chrome öffnen, im Menü "App installieren". Die Tabelle gilt genauso.

---

## D. So trainierst du

Die Seite **Heute** führt dich in vier Schritten durch rund 15 Minuten:

1. **Aufwärmen**, 2 Minuten, laut gesprochen.
2. **Gespräch**, 8 Minuten. Die App schlägt ein Szenario vor und wählt die Figur. Überlege
   kurz, was du sagen würdest, wähle dann eine Antwort und **sprich sie laut**. Die Figur darf
   gehen, wenn es ihr reicht. Manche Gespräche sind nicht zu gewinnen, dort zählt, das früh zu
   merken und freundlich zu beenden.
3. **Feedback und ein Replay**, 3 Minuten. Jede Aussage belegt die App mit einer Antwort aus
   dem Gespräch und nennt einen nächsten Schritt. Mit "Diese Stelle neu spielen" probierst du
   eine andere Antwort.
4. **Mission**, 2 Minuten: eine kleine Aufgabe für die echte Welt. Du schätzt vorher, wie sie
   ausgeht, und trägst danach ein, wie es war.

Dazu, wenn es passt:

- **Event:** Eine Veranstaltung eintragen, die App stellt Trainings und Missionen dafür
  zusammen.
- **Reflexion:** Nach einem echten Gespräch festhalten, was war. Personen nur mit Rolle, nie
  mit Namen.
- **Daten:** Verbrauch, Export, Löschen und "Figuren durchgehen", falls dir eine Figur falsch
  vorkommt. Ein Satz genügt.

Steht irgendwo, dass die Daten nicht reichen, ist das ehrlich gemeint und kein Fehler. Zahlen
zeigt die App nur, wenn du sie aufklappst.

---

## E. Betrieb

| Was | Wie |
|---|---|
| **Update einspielen** | Neuen Stand herunterladen (A1, Punkt 3 und 4), darin `npm ci`, dann `npm run deploy`. Deine Daten bleiben, ein Zugangscode wird nicht noch einmal verlangt. |
| **Update macht Ärger** | `npx wrangler rollback` holt den vorigen Stand zurück, die Daten bleiben |
| **Prüfen, ob alles steht** | `npm run preflight` auf dem Rechner, `/api/health` in der App |
| **Zugangscode ändern** | `npx wrangler secret put APP_ACCESS_CODE`. Alle Geräte müssen ihn neu eingeben |
| **Handy verloren** | Zugangscode ändern, dann ist das alte Gerät draußen |
| **Grenze für Rückfragen ändern** | Voreingestellt sind 50 am Tag. Der Stand steht unter Daten. Ändern: `npx wrangler secret put KI_ANFRAGEN_PRO_TAG` |
| **Key austauschen** | In Google AI Studio den alten löschen, einen neuen anlegen, dann B3 wiederholen |
| **Anderes KI-Modell** | Siehe B4 |
| **Daten sichern** | Unter Daten, "Export". Einen Weg, den Export wieder einzuspielen, gibt es nicht |
| **Daten löschen** | Unter Daten. Der Wortlaut von Gesprächen verschwindet nach 90 Tagen von selbst, Bewertungen bleiben |

Ohne Internet und Konto auf dem eigenen Rechner ausprobieren: [`LOKAL-STARTEN.md`](LOKAL-STARTEN.md).

---

## F. Wenn etwas nicht geht

### Auf dem Rechner

| Meldung | Lösung |
|---|---|
| "command not found: npm" oder "npm ist nicht erkannt" | Node.js fehlt oder das Terminal war beim Installieren offen. Terminal neu öffnen |
| "Wrangler requires at least Node.js" | Node.js ist zu alt, siehe A1 |
| "Could not read package.json" oder "Missing script" | Das Terminal steht im falschen Ordner, siehe A1, Punkt 4 |
| "Nicht bei Cloudflare angemeldet" | `npx wrangler login` |
| Deploy bricht ab | Grund steht in der letzten Zeile. Beheben, `npm run deploy` wiederholen |
| "Geheimnisse" mit `FEHLER` | Den Key aus der `.env`-Datei nach `.dev.vars` verschieben |
| `npm run check` kennt das Modell nicht | Google hat es abgeschaltet. Einen der genannten Namen als `GEMINI_MODEL` setzen, siehe B4 |

### In der App

| Meldung | Lösung |
|---|---|
| "Noch ein Schritt" | Zugangscode fehlt oder ist zu kurz: `npx wrangler secret put APP_ACCESS_CODE` |
| "Zu viele Versuche" | Zehnmal falscher Code. 15 Minuten warten, angemeldete Geräte laufen weiter |
| "Noch nicht gespeichert" | Einfach weitermachen. Die App holt es nach, sobald die Verbindung da ist |
| "Dafür fehlt ein GEMINI_API_KEY" | Siehe B3. Das Training läuft auch ohne |
| "Der API-Key fehlt oder wird abgelehnt" | Key neu kopieren und B3 wiederholen |
| "Das kostenlose Kontingent bei Google ist gerade erschöpft" | Eine Minute warten. Kommt es wieder, ist es für heute leer |
| "Für heute sind ... Rückfragen an die KI erreicht" | Die eigene Grenze der App, siehe E |
| "Der KI-Anbieter ist gerade überlastet" | Ein paar Minuten warten oder ein anderes Modell setzen, siehe B4 |
| "Gerade nicht erreichbar" | Direkt nach einem Update normal, kurz warten |
| "Tagesgrenze des kostenlosen Tarifs" | Morgen geht es weiter. Kommt das ohne viel Nutzung, ruft jemand Fremdes die Adresse auf |
| Seite lädt nicht, Fehler 1101 oder 1102 | `npx wrangler tail` starten, Seite neu laden. Die Ausgabe zeigt die Ursache |

---

## Was noch offen ist

1. **Kein Lauf auf einem echten Cloudflare-Konto.** Auf dem eigenen Rechner gelten keine
   Tarifgrenzen. Die wichtigste ist die Rechenzeit je Aufruf. Die App ist darauf ausgelegt
   (E80), nachgewiesen ist es erst nach Teil A. Ebenso offen: wie sie reagiert, wenn Cloudflare
   sie mitten in der Nutzung neu startet.
2. **Rückfragen sind in der App noch nie mit echtem Key gelaufen.** Das Modell und seine
   Antwortzeit stammen aus deinem Benchmark. Das klärt Teil B.
3. **Das iPhone ist ungetestet.** Das klärt Teil C.
4. **Cloudflare und Google sind US-Unternehmen.** Die Datenbank liegt in der EU. Das regelt den
   Speicherort, nicht den rechtlichen Zugriff. Die Verträge zur Auftragsverarbeitung sind nicht
   geprüft.
5. **Die Adresse ist öffentlich, nur der Inhalt nicht.** Wer sie kennt, kann das tägliche
   Kontingent bei Cloudflare leer rufen. Dann steht die App bis zum nächsten Tag. Kosten
   entstehen nicht, Daten sieht niemand.
6. **Daten aus einer früheren Supabase-Datenbank werden nicht übernommen.**
7. **Die 41 vorbereiteten Gespräche hat Claude geschrieben.** Jeder Schritt verweist auf ein
   belegtes Prinzip, der Wortlaut und die Reaktionen sind Annahmen. Klingt etwas falsch, sag
   Bescheid oder ändere es in `knowledge/dialoge/`.
8. **Auswählen ist leichter als selbst formulieren.** Dass das Training auf echte Gespräche
   überträgt, ist nicht belegt. Am meisten bringen vermutlich die Missionen.

Technik und Betrieb im Detail: `docs/12-betrieb.md`. Warum so gebaut:
`docs/01-entscheidungen.md`, E78 bis E90.
