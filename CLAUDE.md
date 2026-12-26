# Hinweise für Claude

Kurzfassung für eine neue Session. Die Langfassung steht in `docs/`.

## Was das ist

Ein persönliches Kommunikationstraining für **einen** Nutzer: CEO eines
Unternehmens, das Automatisierung und GoHighLevel mit KI an Handwerksbetriebe
verkauft (Tischler, Dachdecker, Bau, SHK). Trainiert werden Networking,
Business Transition und Discovery, später Dating und Social.

## Vor jeder Änderung lesen

| Datei | Warum |
|---|---|
| `docs/01-entscheidungen.md` | 88 getroffene Entscheidungen mit Begründung. Nichts davon ohne Anlass umwerfen. |
| `docs/04-evidence-map.md` | Die 20 belegten Prinzipien und 8 Mythen. Trainingsinhalte brauchen eine Prinzip-Referenz. |
| `docs/06-trainingsmethodik.md` | Die Feedback-Regeln. Sie sind nicht Geschmackssache. |

## Regeln, die nicht verhandelbar sind

1. **Jede Feedback-Aussage braucht ein wörtliches Zitat aus dem Nutzertext.**
   `evaluations.quote` ist Pflichtfeld auf Schemaebene, und `evaluateSession`
   prüft den Inhalt gegen das Transkript. Ein Beleg, der dort nicht steht, wird
   verworfen, nicht gespeichert.
2. **Keine Zahlen im sichtbaren Feedbacktext.** Werte sind aufklappbar und
   tragen immer ihre Datenbasis. Grundlage: Feedback auf Personenebene
   verschlechtert in über einem Drittel der Fälle die Leistung.
3. **Reicht die Datenlage nicht, sagt die App das.** Kein erfundener Trend.
   `confidence: "insufficient"` ist ein gültiger und häufiger Zustand.
4. **Der verdeckte Personazustand muss fallen können,** und die Figur muss das
   Gespräch beenden dürfen. Ohne das trainiert der Nutzer in einer Welt ohne
   Konsequenzen.
5. **Reale Personen nur mit Rolle, nie mit Namen.** Das Formular erzwingt das.
6. **IDs in `knowledge/*.yaml` sind ASCII und ändern sich nie.** Inhalte sind
   Deutsch mit echten Umlauten.
7. **Kein Modellaufruf, wo eine Regel reicht.** Szenarienvorschlag und
   Event-Vorbereitung laufen bewusst ohne API.
8. **In der Welt dating_social wird nie bewertet, ob die Figur anbeißt.**
   Bewertet werden Klarheit, Ablehnbarkeit und der Umgang mit einem Nein. Keine
   Figur belohnt Beharrlichkeit nach einem Nein.
9. **Keine Eurobeträge in der App.** Preise veralten schneller als der Code,
   und eine veraltete Zahl wird geglaubt. Verbrauch wird in Tokens gezeigt,
   umgerechnet wird beim Anbieter. Ein Browsertest prüft das.
10. **Jeder Modellaufruf hat eine Obergrenze.** Ein Gespräch endet nach 20
    eigenen Beiträgen. Ohne Grenze ist ein vergessener Tab ein Kostenrisiko,
    und fachlich trainiert ein 40-Züge-Gespräch etwas, das nicht vorkommt.

## Was wo liegt

```
src/engine/metrics.ts      Kennzahlen aus dem Transkript, ohne Modell
src/engine/simulation.ts   Ein Zug, gestreamt, mit verdecktem Zustand
src/engine/evaluation.ts   Bewertung, strukturierte Ausgabe
src/engine/prompts.ts      Alle Prompttexte, an einer Stelle
src/engine/providers/      Anbieterschnittstelle, Gemini, Anthropic, Fake
src/lib/evaluation-job.ts  Bewertung als Auftrag, nicht als Wartezeit
src/lib/access-control.ts  Wem gehoert ein Datensatz
src/lib/eingang.ts         Alles vor der App: Zugang, Bremse, Neustart (E82, E83)
src/lib/zugang.ts          Zugangscode (E81)
src/lib/kontingent.ts      Tagesgrenze fuer die KI (E84)
src/db/bedingt.ts          Prüfen und Schreiben in einer Anweisung (E59, E79)
src/db/nochmal.ts          Bezahlte Ergebnisse bei Aussetzern speichern (E83)
worker.ts                  Einstieg auf Cloudflare: Eingang, App, Zeitplan (E78)
wrangler.jsonc             Was bei Cloudflare laeuft
scripts/deploy.ts          Das ganze Deployment, ein Befehl
src/lib/conversation-limits.ts  Wie lang ein Gespraech sein darf
src/lib/smoke-verdict.ts   Das Urteil des Rauchtests
src/lib/ratenlimit.ts      Rauchtest wartet, wenn der Anbieter bremst
src/lib/usage.ts           Tokenverbrauch zusammenrechnen
src/lib/recommend.ts       Welches Szenario als Nächstes
src/lib/radar.ts           Heute üben und zuletzt gewachsen (E50)
tests/mobil.mjs            Handyprüfung für die Browsersuiten
tests/server.mjs           Startet den Worker für Tests, mit eigener Datenbank
src/lib/eventprep.ts       Vorbereitung auf eine Veranstaltung
src/lib/replay.ts          Replay-Schritte, wann ein Beispielsatz sichtbar ist
src/lib/calibration.ts     Vorhersage gegen Realität
src/lib/speech.ts          Sprechtempo und Füllwörter
src/lib/daily.ts           Der Tagesablauf in vier Schritten
src/lib/zeit.ts            Datum und Uhrzeit, immer deutsche Zeit (E51)
src/lib/rolle.ts           Erkennt Namen, wo nur eine Rolle stehen darf
src/lib/entwurf.ts         Angefangene Texte überstehen Neuladen (E55)
src/lib/eingabe.ts         Steuerzeichen und Höchstlänge von Feldern (E63, E65)
app/zurueck.tsx            Zurück und Vor zeigen den heutigen Stand (E67, E86)
app/save-form.tsx          Alle Eingabeformulare: nichts geht verloren (E54)
knowledge/*.yaml           Wissensbasis, mit validate.py geprüft
knowledge/scenarios-*.yaml Eine Datei je Trainingswelt
```

## Vor dem Commit

```bash
npx tsc --noEmit
npm test
python3 knowledge/validate.py
npm run seed && npm run build
npm run e2e:alle     # alle vier Browsersuiten, startet eigene Server
```

`npm start` startet den gebauten Worker in Cloudflares Laufzeit. Nur das zählt
als Test: `npm run dev` läuft in Node und verhält sich an einigen Stellen anders.

Vor einem Deployment zusaetzlich `npm run preflight`, und als Go/No-Go
`npm run smoke`. Der Rauchtest kostet Geld und faellt selbst ein Urteil
(Exitcode 1 bei Nichtbestehen). Seine Ausgabe einmal ohne Kosten sehen:
`SMOKE_ALLOW_FAKE=1 npm run smoke`.

Einzeln brauchen zwei Suiten verschiedene Server: `e2e` prueft unter anderem,
dass ein fehlender Key verstaendlich gemeldet wird, `e2e:gespraech` braucht einen
Anbieter, der antwortet. Beide raeumen ihre Daten am Ende ab.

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

- **Die Verdrahtung von Simulation und Bewertung ist getestet, die Qualität
  nicht.** `npm run e2e:gespraech` läuft den ganzen Weg mit `AI_PROVIDER=fake`
  durch. Was das nicht beantwortet: ob ein echtes Modell den verdeckten Zustand
  ehrlich fallen lässt. Dafür gibt es `npm run smoke`, und das ist weiterhin
  das Go/No-Go für das Produkt. In der Entwicklungsumgebung gab es keinen Key.
- **Der AI-Anbieter ist austauschbar.** `AI_PROVIDER` entscheidet, Standard ist
  Gemini. Simulation und Bewertung rufen nur `provider()` auf, nie ein SDK
  direkt. Wer einen Anbieter hinzufügt, fasst nur `src/engine/providers/` an.
- **Modellnamen sind keine Konstanten.** `verifyModels()` schlägt sie beim
  Anbieter nach. Standardwerte stehen in `src/engine/providers/*.ts` und
  veralten.
- Die Bezugserkennung in `metrics.ts` arbeitet mit Wortstämmen und Komposita,
  nicht mit Bedeutung. Wer mit anderen Worten auf dasselbe eingeht, wird nicht
  erkannt. Ein Treffer ist aussagekräftig, ein Nicht-Treffer nicht zwingend ein
  Fehler.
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
