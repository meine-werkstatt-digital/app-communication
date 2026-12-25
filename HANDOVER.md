# Kostenlos online bringen

Die App läuft komplett auf Cloudflare: Hosting und Datenbank zusammen, **0 EUR**
im kostenlosen Tarif. Kein Supabase, kein Vercel, kein Docker.

Stand 25.12.2026: gebaut, gehärtet und in Cloudflares Laufzeit auf dem eigenen
Rechner getestet. Auf einem echten Cloudflare-Konto ist sie noch nicht gelaufen.

---

## Was kostet was

| Baustein | Kosten |
|---|---|
| Hosting (Cloudflare Workers) | 0 EUR |
| Datenbank (Cloudflare D1, in der EU) | 0 EUR |
| Missionen, Kalibrierung, Reflexion, Event-Vorbereitung | 0 EUR, laufen ohne KI |
| Gespräche und Feedback mit echter KI | brauchen einen API-Key, siehe unten |

Die Grenzen des kostenlosen Tarifs liegen weit über dem, was ein Nutzer
braucht: 100.000 Aufrufe am Tag, 5 GB Speicher. Wird eine Grenze erreicht,
hört die App bis zum nächsten Tag auf, statt Geld zu kosten. Tarife ändern
sich, bitte vor dem Start einmal auf der Cloudflare-Seite nachsehen.

---

## In 3 Minuten online

Einmal vorher: [Node.js](https://nodejs.org) Version 22 installieren, ein
kostenloses Cloudflare-Konto anlegen (die E-Mail-Adresse dort bestätigen) und
dieses Projekt herunterladen. Dann im Terminal, im Ordner des Projekts:

**1. Installieren**

```bash
npm ci
```

**2. Bei Cloudflare anmelden** (öffnet den Browser, dort auf "Allow")

```bash
npx wrangler login
```

**3. Veröffentlichen**

```bash
npm run deploy
```

Das legt die Datenbank an, spielt die Inhalte ein und veröffentlicht die App.
Zwischendurch fragt es höchstens zwei Dinge:

- beim allerersten Mal einen Namen für deine Adresse bei `workers.dev`
- deinen **Zugangscode**. Denk dir einen aus, mindestens 16 Zeichen, zum Beispiel
  vier zufällige Wörter. Kürzere nimmt die App nicht an. Beim Tippen sieht man
  nichts oder nur Sterne.

Die Adresse steht am Ende von Schritt 4 der Ausgabe. Aufrufen, Code eingeben,
fertig. Ohne Code bleibt die App geschlossen.

Danach hat sich eine Zeile in `wrangler.jsonc` geändert: die Kennung deiner
Datenbank. Sie ist kein Geheimnis und gehört mit ins Repository.

**4. Auf das Handy:** Android: Adresse in Chrome öffnen, im Menü "App
installieren". iPhone: in Safari öffnen, "Teilen", dann "Zum Home-Bildschirm".

### Nach dem ersten Mal, 10 Minuten

Hier zeigt sich, was sich vorher nicht prüfen ließ. Der Reihe nach, bei einem
Fehler hilft die Tabelle unten:

1. Adresse in einem privaten Fenster öffnen. **Es muss die Code-Abfrage kommen.**
2. Anmelden und jede Seite einmal öffnen: Heute, Training, Event, Missionen,
   Reflexion, Daten.
3. Eine Mission anlegen, Seite neu laden. Sie muss noch da sein.
4. An die Adresse `/api/health` anhängen. Datenbank, Wissensbasis und
   Zugangsschutz müssen auf `"ok":true` stehen. Ohne API-Key steht oben
   trotzdem `"ok":false`, das ist richtig so.
5. Auf dem Handy, dafür muss die KI antworten (nächster Abschnitt, zum Ansehen
   reicht `fake`):
   - Einen Satz senden. Antwort, Feld und "Senden" müssen über der Tastatur
     erreichbar sein.
   - "Die Figur vorlesen lassen" antippen. Du hörst sofort "Vorlesen ist an".
     Fehlt der Schalter, hat das Handy keine deutsche Stimme.
   - "Sprechen statt tippen" antippen und das Mikrofon einmal ablehnen. Die App
     muss dann von selbst auf Tippen umschalten.
   - Mitten im Gespräch in eine andere App wechseln und zurück. Kein Satz darf
     fehlen oder doppelt sein.
6. Am nächsten Tag im Cloudflare-Dashboard beim Worker unter Logs nach
   `[aufbewahrung]` suchen. Steht es da, läuft die tägliche Löschung.

---

## Echte KI-Antworten einschalten

Ohne Key laufen alle Teile ohne KI. Gespräche und Feedback sagen dann, dass der
Key fehlt.

Key in Google AI Studio anlegen, am besten in einem eigenen Projekt, dann:

```bash
npx wrangler secret put GEMINI_API_KEY
```

Der Key liegt damit verschlüsselt bei Cloudflare, nicht im Code. **Die
Entscheidung davor triffst du:**

| | Gemini Free Tier | Gemini Paid Tier |
|---|---|---|
| Kosten | 0 EUR | nach Verbrauch |
| Deine Texte | **Google darf sie zur Verbesserung seiner Produkte verwenden, auch mit Prüfung durch Menschen** | laut Google nicht dafür verwendet |
| Passt für | Ausprobieren mit erfundenen Inhalten | echte Gespräche, Dating, Kundenkontakte |

Meine Empfehlung: mit Free Tier testen, für echte persönliche Inhalte auf Paid
Tier wechseln und dort ein Budget mit Benachrichtigung einstellen. Am Code
ändert sich nichts. Die Angaben zu Google sind nicht neu geprüft, maßgeblich
sind die aktuellen Bedingungen von Google. Für die EU können Sonderregeln gelten.

Stattdessen Anthropic: `AI_PROVIDER` auf `anthropic` und `ANTHROPIC_API_KEY`
setzen, beides mit `npx wrangler secret put`.

Nur ansehen, ohne Key: `AI_PROVIDER` auf `fake` setzen. Dann antwortet die Figur
mit festen Testsätzen, und die App sagt das auch. Zurück mit
`npx wrangler secret delete AI_PROVIDER`.

### Vor dem ersten ernsthaften Training

```bash
cp .dev.vars.example .dev.vars
```

In `.dev.vars` bei `AI_PROVIDER` den Wert `gemini` und bei `GEMINI_API_KEY` den
Key eintragen, dann:

```bash
npm run smoke
```

Der Test spielt ein gutes und ein schlechtes Gespräch gegen dieselbe Figur und
sagt am Ende BESTANDEN oder NICHT BESTANDEN. **Er ist das Go/No-Go für das
Produkt:** nur er zeigt, ob die Figur wirklich ungeduldig wird. Er ist noch nie
mit einem echten Key gelaufen.

---

## Danach

**Update einspielen:** neuen Stand holen, `npm ci`, dann noch einmal
`npm run deploy`. Deine Daten bleiben.

**Ein Update macht Ärger:** Der vorige Stand kommt so zurück, die Daten bleiben:

```bash
npx wrangler rollback
```

**Prüfen, ob alles steht:**

```bash
npm run preflight
```

In der App selbst zeigt `/api/health` nach der Anmeldung Datenbank,
Wissensbasis, KI und Zugangsschutz.

**Zugangscode ändern:** `npx wrangler secret put APP_ACCESS_CODE`. Alle Geräte
müssen ihn danach neu eingeben.

**Kostenbremse:** Nach 200 Anfragen an die KI ist für den Tag Schluss, das sind rund
neun lange Gespräche. Der Stand steht in der App unter Daten. Ändern:
`npx wrangler secret put KI_ANFRAGEN_PRO_TAG`.

**Daten sichern oder löschen:** in der App unter Daten. Gesprächsverläufe werden
nach 90 Tagen automatisch gelöscht, Bewertungen bleiben.

---

## Wenn etwas nicht geht

| Meldung | Lösung |
|---|---|
| "Noch ein Schritt" im Browser | Zugangscode fehlt oder ist zu kurz: `npx wrangler secret put APP_ACCESS_CODE` |
| "Zu viele Versuche" | Zehnmal falscher Code. 15 Minuten warten, angemeldete Geräte laufen weiter |
| "Gerade nicht erreichbar" | Direkt nach einem Update normal, kurz warten. Bleibt es, siehe letzte Zeile |
| "Für heute sind ... Anfragen erreicht" | Kostenbremse, siehe oben |
| "Tagesgrenze des kostenlosen Tarifs" | Morgen geht es weiter. Kommt das ohne viel Nutzung, ruft jemand Fremdes die Adresse auf |
| "Nicht bei Cloudflare angemeldet" | `npx wrangler login` |
| Deploy bricht ab | Grund steht in der letzten Zeile. Beheben und `npm run deploy` wiederholen, das ist gefahrlos |
| Seite lädt nicht, Fehler 1101 oder 1102 | `npx wrangler tail` starten, Seite neu laden, die Ausgabe zeigt die Ursache |

---

## Was noch offen ist

1. **Kein Lauf auf einem echten Cloudflare-Konto.** Getestet ist mit derselben
   Laufzeit auf dem eigenen Rechner. Dort gelten aber keine Tarifgrenzen. Die
   wichtigste ist die Rechenzeit je Aufruf. Die App ist darauf ausgelegt (E80),
   nachgewiesen ist es erst nach dem ersten Deployment. Ebenso offen: wie die App
   reagiert, wenn Cloudflare sie mitten in der Nutzung neu startet.
2. **Echte KI ist ungetestet**, siehe `npm run smoke`.
3. **Cloudflare und Google sind US-Unternehmen.** Die Datenbank wird mit
   Speicherort EU angelegt. Das regelt den Speicherort, nicht den rechtlichen
   Zugriff. Die Verträge zur Auftragsverarbeitung sind nicht geprüft.
4. **Daten aus einer früheren Supabase-Datenbank werden nicht übernommen.**
5. **Die Adresse ist öffentlich, nur der Inhalt nicht.** Wer sie kennt, kann das
   tägliche Kontingent von Cloudflare leer rufen. Dann steht die App bis zum
   nächsten Tag. Kosten entstehen nicht, Daten sieht niemand.
6. **iPhone und Safari sind nur mit der Safari-Engine auf dem Rechner geprüft,**
   nicht auf einem echten Gerät. Tastatur, Mikrofon und Vorlesen dort bitte einmal
   selbst ausprobieren, siehe "Nach dem ersten Mal".

Erledigt: Die acht Figuren, die auf Annahmen beruhen, hast du am 25.12.2026
freigegeben.

Technik und Betrieb im Detail: `docs/12-betrieb.md`. Warum so gebaut:
`docs/01-entscheidungen.md`, E78 bis E87.
