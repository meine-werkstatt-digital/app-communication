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
| `docs/01-entscheidungen.md` | 50 getroffene Entscheidungen mit Begründung. Nichts davon ohne Anlass umwerfen. |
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
src/lib/conversation-limits.ts  Wie lang ein Gespraech sein darf
src/lib/smoke-verdict.ts   Das Urteil des Rauchtests
src/lib/usage.ts           Tokenverbrauch zusammenrechnen
src/lib/recommend.ts       Welches Szenario als Nächstes
src/lib/radar.ts           Heute üben und zuletzt gewachsen (E50)
tests/mobil.mjs            Handyprüfung für beide Browsersuiten
src/lib/eventprep.ts       Vorbereitung auf eine Veranstaltung
src/lib/replay.ts          Replay-Schritte, wann ein Beispielsatz sichtbar ist
src/lib/calibration.ts     Vorhersage gegen Realität
src/lib/speech.ts          Sprechtempo und Füllwörter
src/lib/daily.ts           Der Tagesablauf in vier Schritten
knowledge/*.yaml           Wissensbasis, mit validate.py geprüft
knowledge/scenarios-*.yaml Eine Datei je Trainingswelt
```

## Vor dem Commit

```bash
npx tsc --noEmit
npm test
python3 knowledge/validate.py
npm run build
# Server ohne API-Key starten, dann:
npm run e2e
# Server mit AI_PROVIDER=fake starten, dann:
npm run e2e:gespraech
```

Vor einem Deployment zusaetzlich `npm run preflight`, und als Go/No-Go
`npm run smoke`. Der Rauchtest kostet Geld und faellt selbst ein Urteil
(Exitcode 1 bei Nichtbestehen). Seine Ausgabe einmal ohne Kosten sehen:
`SMOKE_ALLOW_FAKE=1 npm run smoke`.

Die beiden Browsersuiten brauchen verschiedene Server: `e2e` prueft unter
anderem, dass ein fehlender Key verstaendlich gemeldet wird, `e2e:gespraech`
braucht einen Anbieter, der antwortet. Beide raeumen ihre Daten am Ende ab.

Nach jeder Änderung an `knowledge/*.yaml`: `npm run seed`.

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
- 8 von 17 Personas beruhen auf Annahmen über den Handwerksmarkt. Sie tragen
  `assumption: true` und sind vom Nutzer noch nicht bestätigt.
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
