# Hinweise für Claude

Kurzfassung für eine neue Session. Die Langfassung steht in `docs/`.

## Was das ist

Ein persönliches Kommunikationstraining für **einen** Nutzer: CEO eines
Unternehmens, das Automatisierung und GoHighLevel mit KI an Handwerksbetriebe
verkauft (Tischler, Dachdecker, Bau, SHK). Trainiert werden Networking,
Business Transition und Discovery, dazu Dating und Social.

**Kern (E89, E90):** Das Training läuft über vorbereitete Gespräche mit drei bis vier
Antworten je Schritt, ohne KI. Gemini wird nur gefragt, wenn der Nutzer eine
Rückfrage abschickt.

## Vor jeder Änderung lesen

| Datei | Warum |
|---|---|
| `docs/01-entscheidungen.md` | 100 Entscheidungen mit Begründung. Nichts davon ohne Anlass umwerfen. |
| `docs/04-evidence-map.md` | Die 20 belegten Prinzipien und 8 Mythen. Trainingsinhalte brauchen eine Prinzip-Referenz. |
| `docs/06-trainingsmethodik.md` | Die Feedback-Regeln. Sie sind nicht Geschmackssache. |

## Regeln, die nicht verhandelbar sind

1. **Jede Feedback-Aussage braucht ein wörtliches Zitat aus dem Transkript.**
   `evaluations.quote` ist Pflichtfeld. `auswertung()` nimmt es aus der gewählten
   Antwort, ein Unit-Test prüft das für jeden Weg durch jedes Gespräch.
2. **Keine Zahlen im sichtbaren Feedbacktext.** Werte sind aufklappbar und
   tragen immer ihre Datenbasis. Grundlage: Feedback auf Personenebene
   verschlechtert in über einem Drittel der Fälle die Leistung.
3. **Reicht die Datenlage nicht, sagt die App das.** Kein erfundener Trend.
   `confidence: "insufficient"` ist ein gültiger und häufiger Zustand.
4. **Schlechte Antworten haben Folgen,** und die Figur muss das Gespräch beenden
   dürfen (`effect: break`). Ohne das trainiert der Nutzer in einer Welt ohne
   Konsequenzen.
5. **Reale Personen nur mit Rolle, nie mit Namen.** Das Formular erzwingt das.
6. **IDs in `knowledge/*.yaml` sind ASCII und ändern sich nie.** Inhalte sind
   Deutsch mit echten Umlauten.
7. **Kein Modellaufruf ohne abgeschickte Rückfrage.** Training, Auswertung,
   Szenarienvorschlag und Event-Vorbereitung laufen ohne API. Ein Browsertest prüft
   es (E89, E90).
8. **In der Welt dating_social wird nie bewertet, ob die Figur anbeißt.**
   Bewertet werden Klarheit, Ablehnbarkeit und der Umgang mit einem Nein. Keine
   Figur belohnt Beharrlichkeit nach einem Nein.
9. **Keine Eurobeträge in der App.** Preise veralten schneller als der Code,
   und eine veraltete Zahl wird geglaubt. Verbrauch wird in Tokens gezeigt,
   umgerechnet wird beim Anbieter. Ein Browsertest prüft das.
10. **Jeder Modellaufruf hat eine Obergrenze.** Höchstens 50 Rückfragen am Tag,
    300 Zeichen je Frage, begrenzte Antwortlänge. Gezählt wird vor dem Aufruf.

## Was wo liegt

```
knowledge/dialoge/*.yaml   Die vorbereiteten Gespräche, eine Datei je Szenario (E89)
src/engine/dialog.ts       Regeln eines Gesprächs: Weg, Verlauf, Auswertung. Ohne KI
src/lib/training.ts        Gespräch laden, Weg speichern
app/train/[sessionId]/     Die Trainingsseite, läuft auch ohne Netz weiter
src/lib/rueckfrage.ts      Der einzige Weg zur KI (E90)
src/engine/prompts.ts      Der Prompt für Rückfragen
src/engine/providers/      Anbieterschnittstelle, Gemini, Fake
src/lib/ki-fehler.ts       Fehler in einen verständlichen Satz übersetzen
src/lib/access-control.ts  Wem gehoert ein Datensatz
src/lib/eingang.ts         Alles vor der App: Zugang, Bremse, Neustart (E82, E83)
src/lib/zugang.ts          Zugangscode (E81)
src/lib/kontingent.ts      Tagesgrenze fuer die KI (E84)
src/db/bedingt.ts          Prüfen und Schreiben in einer Anweisung (E59, E79)
src/db/nochmal.ts          Antworten der KI bei Aussetzern speichern (E83)
worker.ts                  Einstieg auf Cloudflare: Eingang, App, Zeitplan (E78)
wrangler.jsonc             Was bei Cloudflare laeuft
scripts/deploy.ts          Das ganze Deployment, ein Befehl
scripts/check-regeln.mjs   Lint-Katalog L1 L2 L4 L5 L8, ohne neue Abhaengigkeit
src/lib/ratenlimit.ts      Erkennt, wenn der Anbieter bremst
src/lib/usage.ts           Tokenverbrauch zusammenrechnen
src/lib/recommend.ts       Welches Szenario als Nächstes
src/lib/radar.ts           Heute üben und zuletzt gewachsen (E50)
src/engine/__tests__/testdatenbank.ts  Echte SQLite im Speicher für Unit-Tests (E94)
tests/mobil.mjs            Handyprüfung für die Browsersuiten
tests/e2e-barrierefrei.mjs WCAG 2.2 AA mit axe-core, dazu eigene Regeln und deutsche Wörter (E92, E93)
tests/training.mjs         Handgriffe für das Training in den Browsersuiten
tests/server.mjs           Startet den Worker für Tests, mit eigener Datenbank
src/lib/eventprep.ts       Vorbereitung auf eine Veranstaltung
src/lib/replay.ts          Replay-Schritte
src/lib/calibration.ts     Vorhersage gegen Realität
src/lib/daily.ts           Der Tagesablauf in vier Schritten
src/lib/zeit.ts            Datum und Uhrzeit, immer deutsche Zeit (E51)
src/lib/rolle.ts           Erkennt Namen, wo nur eine Rolle stehen darf
src/lib/entwurf.ts         Angefangene Texte überstehen Neuladen (E55)
src/lib/eingabe.ts         Steuerzeichen und Höchstlänge von Feldern (E63, E65)
src/lib/formwerte.ts       Zahlen, Kennungen und Datum aus Formularen, auf dem Server geprüft (E91)
src/lib/actions.ts         Server Actions: nur Schreiben. Jeder Export ist vom Browser aufrufbar
src/lib/lesen.ts           Lesende Abfragen für mehrere Seiten, bewusst keine Server Actions (E91)
public/_headers            Statische Dateien darf der Browser behalten (E91)
app/zurueck.tsx            Zurück und Vor zeigen den heutigen Stand (E67, E86)
app/doppeltipp.tsx         Der zweite Tipp eines Doppeltipps zählt im Training nicht (E96)
app/frueh.ts               Tipps, bevor React bereit ist, werden nachgeholt (E62, E97)
app/haengt-fest.tsx        Meldung und Ausweg, wenn der Server nicht antwortet (E99)
app/save-form.tsx          Alle Eingabeformulare: nichts geht verloren (E54)
knowledge/*.yaml           Wissensbasis, mit validate.py geprüft
knowledge/scenarios-*.yaml Eine Datei je Trainingswelt
```

## Vor dem Commit

```bash
npx tsc --noEmit
npm test
npm run check:regeln
python3 knowledge/validate.py
npm run seed && npm run build
npm run e2e:alle     # alle fünf Browsersuiten, startet eigene Server
```

`npm start` startet den gebauten Worker in Cloudflares Laufzeit. Nur das zählt
als Test: `npm run dev` läuft in Node und verhält sich an einigen Stellen anders.

Vor einem Deployment zusätzlich `npm run preflight`. `npm run smoke` stellt mit
echtem Key drei Rückfragen und misst die Antwortzeit. Ohne Key ansehen:
`SMOKE_ALLOW_FAKE=1 AI_PROVIDER=fake npm run smoke`.

Einzeln brauchen zwei Suiten verschiedene Server: `e2e` prüft das Training ohne
Key, `e2e:gespraech` braucht für Rückfragen einen Anbieter, der antwortet. Beide räumen ihre Daten am Ende ab.

Nach jeder Änderung an `knowledge/*.yaml`: `npm run seed`.

## Datenbank (Cloudflare D1, also SQLite)

- Keine offenen Transaktionen. Zusammengehöriges in `db().batch([...])`, eine
  Bedingung gehört in die Anweisung selbst (`zeileWenn`, E79).
- Höchstens 100 gebundene Werte je Abfrage. Keine Listen mit IDs übergeben,
  sondern Unterabfragen.
- Alles, was Wortlaut speichert, als `batch`, auch eine einzelne Anweisung. Sonst
  steht der Text bei einem Fehler im Serverlog (E83).
- Geheimnisse nur in `.dev.vars` oder mit `wrangler secret put`. Der Inhalt von
  `.env`-Dateien landet beim Build im Worker.

## Bekannte Grenzen

- **Die Gespräche sind von Claude geschrieben,** nicht aus echten Gesprächen
  abgeleitet. Wie eine Figur reagiert, ist eine begründete Annahme. Jeder Schritt
  verweist auf ein belegtes Prinzip, der Wortlaut selbst ist nicht belegt.
- **Auswählen ist leichter als selbst formulieren.** Ob das Training auf echte
  Gespräche überträgt, ist nicht belegt. Deshalb bleiben die Missionen der Kern.
- **Rückfragen sind hier nie mit einem echten Key gelaufen.** Getestet ist die
  Verdrahtung mit `AI_PROVIDER=fake`. Die Qualität zeigt `npm run smoke`.
- **Der Modellname veraltet.** Standard ist `gemini-3.5-flash-lite`, ersetzbar mit
  `GEMINI_MODEL`. `npm run check` schlägt ihn beim Anbieter nach.
- Freie Gespräche von vor E89 sind nur noch lesbar. `evaluation_jobs` und einige
  Spalten in `session_turns` bleiben allein dafür.
- 8 von 17 Personas beruhen auf Annahmen über den Handwerksmarkt. Der Nutzer hat
  sie am 25.12.2026 freigegeben (E87). `assumption: true` bleibt, denn belegt sind
  sie dadurch nicht.
- iOS ist nie auf einem echten Gerät geprüft, nur mit WebKitGTK auf dem Rechner
  (E86). Das findet Fehler der Engine, nicht die der iPhone-Tastatur.
- Eigentümerschaft wird geprüft (`src/lib/access-control.ts`), aber gegen eine
  Konstante, nicht gegen eine Anmeldung. Für einen zweiten Nutzer muss `USER`
  aus der Sitzung kommen. Das ist die einzige Stelle, die dafür zu ändern ist.

## Ton

Deutsch, direkt, keine Gedankenstriche. Ehrlichkeit vor Hilfsbereitschaft:
Unsicherheit benennen, Annahmen als Annahmen kennzeichnen, keine erfundenen
Quellen.

## Arbeitsweise (Playbook 24.12.2026)

- Ziel verstehen, dann selbst den besten Weg wählen.
- Vor dem Pull Request den Skill `verify` unter `.claude/skills/verify/SKILL.md`
  ausführen und das Ergebnis in den PR schreiben.
- Bei Unklarheit zu Architektur, Kosten oder Sicherheit: Frage an Felix als
  `[ENTSCHEIDUNG]`.
- Nie mergen. Jeder Auftrag endet mit einem Pull Request.
- Keine Zugangsdaten, keine echten Kundendaten, nichts senden.
- 0 EUR. In Tests und lokaler Prüfung gilt `AI_PROVIDER=fake`. Keine echten
  API-Keys. `npm run smoke` gegen einen echten Key kostet Geld und läuft nur
  nach Freigabe.
- Bestehende `[ENTSCHEIDUNG]`-Punkte nicht anfassen.
- Deutsch, keine Gedankenstriche.

Vor Änderungen lesen:

- `docs/PRODUCT_PRINCIPLES.md`
- `docs/DESIGN_PRINCIPLES.md`
- `docs/THREAT_MODEL.md`
