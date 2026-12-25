# Benutzerhandbuch

Alles, was du brauchst, um die App online zu bringen, mit echter KI zu verbinden, auf dem
iPhone zu prüfen und damit zu trainieren. Vorkenntnisse sind nicht nötig.

| Teil | Was du danach hast | Aufwand |
|---|---|---|
| [A. Cloudflare](#a-cloudflare-app-online-bringen) | Die App läuft unter deiner eigenen Adresse | einmal rund 20 Minuten |
| [B. Google-Key und Rauchtest](#b-google-key-und-rauchtest) | Die Figuren antworten, und du weißt, ob sie etwas taugen | einmal rund 20 Minuten |
| [C. iPhone-Test](#c-iphone-test) | Du weißt, ob alles auf deinem Handy geht | einmal rund 15 Minuten |
| [D. Trainieren](#d-so-trainierst-du) | Der tägliche Ablauf | 15 Minuten am Tag |
| [E. Betrieb](#e-betrieb) | Update, Zugangscode, Daten | bei Bedarf |
| [F. Wenn etwas nicht geht](#f-wenn-etwas-nicht-geht) | Meldungen und Lösungen | bei Bedarf |

Die Zeiten sind geschätzt. A, B und C bitte in dieser Reihenfolge.

**Stand 25.12.2026:** gebaut und in Cloudflares Laufzeit auf dem eigenen Rechner getestet. Auf
einem echten Cloudflare-Konto, mit echter KI und auf einem echten iPhone ist die App noch
nie gelaufen. Diese drei ersten Male machst du mit diesem Handbuch.

---

## Was es kostet

| Baustein | Kosten |
|---|---|
| Hosting und Datenbank bei Cloudflare, kostenloser Tarif | 0 EUR |
| Missionen, Kalibrierung, Reflexion, Event-Vorbereitung | 0 EUR, laufen ohne KI |
| Gespräche und Feedback mit Google Gemini, Free Tier | 0 EUR, dafür darf Google die Texte verwenden |
| Gespräche und Feedback mit Google Gemini, Paid Tier | nach Verbrauch |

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
| 2. Code eingeben | Die Seite "Heute" erscheint, mit dem Hinweis "Kein GEMINI_API_KEY gesetzt". Das ist noch richtig so |
| 3. Oben jede Seite öffnen: Heute, Training, Event, Missionen, Reflexion, Daten | Jede lädt ohne Fehler |
| 4. Unter Missionen eine anlegen, Seite neu laden | Sie ist noch da |
| 5. An die Adresse `/api/health` anhängen | Bei `datenbank`, `wissensbasis` und `zugangsschutz` steht `"ok":true`. Ganz vorn steht noch `"ok":false`, weil der Key fehlt |
| 6. Am nächsten Tag: im Cloudflare-Dashboard den Worker `kommunikationstraining` öffnen, dort die Logs, nach `[aufbewahrung]` suchen | Ein Eintrag von der Nacht. Dann läuft das tägliche Löschen alter Gespräche |

---

## B. Google-Key und Rauchtest

### B1. Erst entscheiden: Free Tier oder Paid Tier

| | Free Tier | Paid Tier |
|---|---|---|
| Kosten | 0 EUR | nach Verbrauch |
| Deine Texte | **Google darf sie zur Verbesserung seiner Produkte verwenden, auch mit Prüfung durch Menschen** | laut Google nicht dafür verwendet |
| Passt für | Rauchtest und Ausprobieren mit erfundenen Inhalten | echte Gespräche, Dating, Kundenkontakte |

**Empfehlung:** mit Free Tier anfangen und nur Erfundenes schreiben. Für echte Inhalte auf
Paid Tier wechseln und dort ein Budget mit Benachrichtigung einstellen. An der App ändert sich
dadurch nichts.

Die Angaben sind nicht neu geprüft, maßgeblich sind die aktuellen Bedingungen von Google. Achte
darauf, was dort für die EU steht: Soweit ich weiß, verlangt Google den bezahlten Tarif, sobald
man eine App anderen in der EU anbietet. Hier bist du der einzige Nutzer.

### B2. Key anlegen

Die Seite von Google kann inzwischen anders aussehen, der Weg bleibt derselbe.

1. [aistudio.google.com/apikey](https://aistudio.google.com/apikey) öffnen und mit deinem
   Google-Konto anmelden.
2. "API-Schlüssel erstellen" wählen ("Create API key").
3. Dabei ein **neues Projekt** anlegen, zum Beispiel "Kommunikationstraining". Nimm nicht das
   Projekt deiner anderen Automatisierungen, sonst teilen sich beide dieselben Grenzen.
4. **Keine Abrechnung einrichten**, wenn es bei 0 EUR bleiben soll. In der Liste der Schlüssel
   sollte beim Projekt der kostenlose Tarif stehen ("Free").
5. Den Schlüssel kopieren. Er ist wie ein Passwort: nicht verschicken und in keine andere Datei
   schreiben als in die aus B3.

### B3. Rauchtest auf deinem Rechner

Der Rauchtest beantwortet die wichtigste offene Frage: **Wird die Figur wirklich ungeduldig,
wenn du schlecht spielst, oder bleibt sie immer nett?** Bleibt sie nett, ist das Training
wertlos. Bitte deshalb vor dem ersten echten Training machen.

**1. Einstellungsdatei anlegen**, falls es `.dev.vars` noch nicht gibt. Unter Windows `copy`
statt `cp`.

```bash
cp .dev.vars.example .dev.vars
```

**2. Datei öffnen.** Unter Windows `notepad .dev.vars`.

```bash
open -e .dev.vars
```

Zwei Zeilen ändern und speichern, ohne Leerzeichen und ohne Anführungszeichen:

```
AI_PROVIDER=gemini
GEMINI_API_KEY=hier-dein-Schlüssel
```

**3. Key prüfen.** Kostet nichts.

```bash
npm run check
```

Bei `GEMINI_API_KEY` und `Modelle` muss `ok` stehen. Steht bei "Wissensbasis" `FEHLT`, stört
das hier nicht.

**4. Rauchtest starten**

```bash
npm run smoke
```

Du siehst zwei Gespräche mit dem Dachdecker, ein gut und ein schlecht gespieltes, dann eine
Bewertung und ein Urteil. Das dauert einige Minuten. Kostenlose Keys erlauben nur wenige
Anfragen je Minute. Dann steht dort "Der Anbieter bremst", und es geht von selbst weiter.

| Am Ende steht | Bedeutung | Was du tust |
|---|---|---|
| BESTANDEN | Die Figur reagiert auf gutes und schlechtes Spiel | Weiter mit B4 |
| NICHT BESTANDEN | Die Figur reagiert zu wenig oder falsch | Einmal wiederholen. Bleibt es dabei, die ganze Ausgabe kopieren und melden. Noch nicht ernsthaft trainieren |
| KEIN URTEIL | Das kostenlose Kontingent ist leer | Morgen noch einmal starten |
| Andere Fehlermeldung | Meist Tippfehler im Key oder kein Internet | Schritt 3 wiederholen |

Lies die zwei Gespräche auch selbst. Das Urteil sagt nur, dass die Figur reagiert, nicht, ob
sie wie ein echter Dachdecker klingt. Das kannst nur du beurteilen.

### B4. Key in die App im Netz eintragen

Die Datei von eben gilt nur auf deinem Rechner. Für die App im Netz:

```bash
npx wrangler secret put GEMINI_API_KEY
```

Schlüssel einfügen, Enter. Er liegt damit verschlüsselt bei Cloudflare, nicht im Code. Er gilt
sofort, ein neues Veröffentlichen ist nicht nötig.

**Prüfen:** Der Hinweis "Kein GEMINI_API_KEY gesetzt" auf der Seite "Heute" ist weg, und
`/api/health` beginnt mit `"ok":true`.

### Andere Wege

- **Erst nur ansehen, ohne Key:** `npx wrangler secret put AI_PROVIDER` und als Wert `fake`.
  Die Figur antwortet dann mit festen Testsätzen, und die App sagt das auch. Zurück mit
  `npx wrangler secret delete AI_PROVIDER`.
- **Anthropic statt Google:** `AI_PROVIDER` auf `anthropic` und `ANTHROPIC_API_KEY` setzen.
  Dafür gibt es hier keinen kostenlosen Weg.

---

## C. iPhone-Test

Bisher geprüft ist nur die Technik von Safari auf einem Rechner. Tastatur, Mikrofon und
Vorlesen zeigt erst dein Gerät. Voraussetzung: Teil B ist fertig, oder `AI_PROVIDER` steht auf
`fake`. Schreib beim Testen nur Erfundenes.

### C1. Auf den Home-Bildschirm

1. Deine Adresse in **Safari** öffnen und den Zugangscode eingeben.
2. Unten auf "Teilen" tippen (Quadrat mit Pfeil), dann "Zum Home-Bildschirm", dann
   "Hinzufügen".
3. Die App über das neue Symbol öffnen. Fragt sie noch einmal nach dem Code, gib ihn ein. Das
   iPhone trennt die App vom Browser, das ist normal.

### C2. Zehn Prüfungen

Alles in der App vom Home-Bildschirm. Unter "Training" ein Szenario starten.

| | Tun | So muss es sein |
|---|---|---|
| 1 | App öffnen, durch alle Seiten tippen | Keine Leiste von Safari, nichts ragt seitlich heraus, oben und unten ist nichts verdeckt |
| 2 | Ins Textfeld tippen | Die Tastatur geht auf, die Seite zoomt nicht. Feld und "Senden" sind erreichbar |
| 3 | Drei Sätze schreiben, dann ein Wort löschen wollen | Löschen geht nicht, das ist Absicht. Umlaute und Autokorrektur gehen |
| 4 | "Senden" | Die Antwort erscheint nach und nach. Danach steht dein Satz genau einmal da |
| 5 | "Die Figur vorlesen lassen" einschalten, Ton an | Du hörst sofort "Vorlesen ist an", danach jede neue Antwort |
| 6 | "Sprechen statt tippen" einschalten, "Sprechen" antippen, Mikrofon **ablehnen** | Eine Meldung erscheint, und du kannst wieder tippen |
| 7 | Schalter wieder ein, noch einmal "Sprechen", Mikrofon **erlauben**, einen Satz sagen, "Aufnahme stoppen" | Dein Satz steht im Feld. Fragt das iPhone nicht noch einmal, erlaube das Mikrofon in den Einstellungen bei Safari |
| 8 | Einen halben Satz tippen, in eine andere App wechseln, zurück | Kein Satz fehlt, keiner ist doppelt |
| 9 | "Beenden", dann "Gespräch auswerten" (ab zwei eigenen Beiträgen) | Nach höchstens zwei Minuten steht Feedback da, mit deinen eigenen Worten als Zitat |
| 10 | Flugmodus an, etwas senden, Flugmodus aus, noch einmal senden | Eine deutsche Meldung, dein Text bleibt im Feld, danach klappt es |

**Kein Fehler ist:**

- Der Schalter zum Vorlesen fehlt: Das iPhone hat keine deutsche Stimme geladen. In den
  Einstellungen unter Bedienungshilfen bei den gesprochenen Inhalten eine laden.
- "Sprechen statt tippen" fehlt oder meldet, dass es hier nicht geht: Ich bin nicht sicher, ob
  Apple das in Apps vom Home-Bildschirm erlaubt. Dann in Safari probieren oder das
  Mikrofonsymbol der iPhone-Tastatur nutzen.
- Nach jeder Antwort musst du neu ins Feld tippen: Während die Figur antwortet, ist es gesperrt.

**Etwas anderes geht schief?** Notiere Nummer, iPhone-Modell, iOS-Version (Einstellungen,
Allgemein, Info) und was du gesehen hast, am besten mit Bildschirmfoto.

**Android:** Adresse in Chrome öffnen, im Menü "App installieren". Die Tabelle gilt genauso.

---

## D. So trainierst du

Die Seite **Heute** führt dich in vier Schritten durch rund 15 Minuten:

1. **Aufwärmen**, 2 Minuten, laut gesprochen.
2. **Gespräch**, 8 Minuten. Die App schlägt ein Szenario vor und wählt die Figur. Die Figur
   darf ungeduldig werden und gehen. Manche Gespräche sind nicht zu gewinnen, dort zählt, das
   früh zu merken und freundlich zu beenden. Nach 20 eigenen Beiträgen ist Schluss.
3. **Feedback und ein Replay**, 3 Minuten. Jede Aussage belegt die App mit einem Satz von dir
   und nennt einen nächsten Schritt. Mit "Ab Beitrag ... neu spielen" probierst du die Stelle
   noch einmal.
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
| **Update einspielen** | Neuen Stand herunterladen (A1, Punkt 3 und 4), darin `npm ci`, dann `npm run deploy`. Deine Daten bleiben, ein Zugangscode wird nicht noch einmal verlangt. Für den Rauchtest `.dev.vars` aus dem alten Ordner mitnehmen |
| **Update macht Ärger** | `npx wrangler rollback` holt den vorigen Stand zurück, die Daten bleiben |
| **Prüfen, ob alles steht** | `npm run preflight` auf dem Rechner, `/api/health` in der App |
| **Zugangscode ändern** | `npx wrangler secret put APP_ACCESS_CODE`. Alle Geräte müssen ihn neu eingeben |
| **Handy verloren** | Zugangscode ändern, dann ist das alte Gerät draußen |
| **Grenze für die KI ändern** | Voreingestellt sind 200 Anfragen am Tag, rund neun lange Gespräche. Der Stand steht unter Daten. Ändern: `npx wrangler secret put KI_ANFRAGEN_PRO_TAG` |
| **Key austauschen** | In Google AI Studio den alten löschen, einen neuen anlegen, dann B4 wiederholen |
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
| Rauchtest: "GEMINI_API_KEY fehlt" oder "AI_PROVIDER steht auf fake" | Datei `.dev.vars` prüfen, siehe B3, Punkt 2 |
| `npm run check`: "unbekannte Modelle" | Google hat das Modell abgeschaltet. Einen der genannten Namen bei `MODEL_SIMULATION` und `MODEL_EVALUATION` eintragen, dann den Rauchtest wiederholen. Für die App im Netz beide mit `npx wrangler secret put` setzen |

### In der App

| Meldung | Lösung |
|---|---|
| "Noch ein Schritt" | Zugangscode fehlt oder ist zu kurz: `npx wrangler secret put APP_ACCESS_CODE` |
| "Zu viele Versuche" | Zehnmal falscher Code. 15 Minuten warten, angemeldete Geräte laufen weiter |
| "Kein GEMINI_API_KEY gesetzt" | Siehe B4 |
| "Der API-Key fehlt oder wird abgelehnt" | Key neu kopieren und B4 wiederholen |
| "Das Kontingent beim Anbieter ist erschöpft" | Google bremst. Eine Minute warten. Kommt es wieder, ist das kostenlose Kontingent für heute leer |
| "Für heute sind ... Anfragen erreicht" | Die eigene Grenze der App, siehe E |
| "Der AI-Anbieter ist gerade überlastet" | Ein paar Minuten warten. Dein Text bleibt stehen |
| "Gerade nicht erreichbar" | Direkt nach einem Update normal, kurz warten |
| "Tagesgrenze des kostenlosen Tarifs" | Morgen geht es weiter. Kommt das ohne viel Nutzung, ruft jemand Fremdes die Adresse auf |
| Seite lädt nicht, Fehler 1101 oder 1102 | `npx wrangler tail` starten, Seite neu laden. Die Ausgabe zeigt die Ursache |

---

## Was noch offen ist

1. **Kein Lauf auf einem echten Cloudflare-Konto.** Auf dem eigenen Rechner gelten keine
   Tarifgrenzen. Die wichtigste ist die Rechenzeit je Aufruf. Die App ist darauf ausgelegt
   (E80), nachgewiesen ist es erst nach Teil A. Ebenso offen: wie sie reagiert, wenn Cloudflare
   sie mitten in der Nutzung neu startet.
2. **Echte KI ist ungetestet.** Auch die am 25.12.2026 geschärften Figuren (E88). Das klärt Teil B.
3. **Das iPhone ist ungetestet.** Das klärt Teil C.
4. **Cloudflare und Google sind US-Unternehmen.** Die Datenbank liegt in der EU. Das regelt den
   Speicherort, nicht den rechtlichen Zugriff. Die Verträge zur Auftragsverarbeitung sind nicht
   geprüft.
5. **Die Adresse ist öffentlich, nur der Inhalt nicht.** Wer sie kennt, kann das tägliche
   Kontingent bei Cloudflare leer rufen. Dann steht die App bis zum nächsten Tag. Kosten
   entstehen nicht, Daten sieht niemand.
6. **Daten aus einer früheren Supabase-Datenbank werden nicht übernommen.**

Technik und Betrieb im Detail: `docs/12-betrieb.md`. Warum so gebaut:
`docs/01-entscheidungen.md`, E78 bis E88.
