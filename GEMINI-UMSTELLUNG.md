> **Veraltet seit 25.12.2026.** Beschreibt den Stand mit Supabase und Vercel. Beides
> gibt es nicht mehr (E78). Gültig ist [`HANDOVER.md`](HANDOVER.md).

# Antwort auf den Deployment-Nachtrag

An den Entwickler. Bezug: `DEPLOYMENT-NACHTRAG.md`.

Kurzfassung: Der Nachtrag ist gut, und fast alles darin ist umgesetzt. Aber
nicht Schritt 2. Der Codeumbau ist bereits erledigt, und zwar anders als
vorgeschlagen. Dazu kommen zwei Korrekturen, die vor dem Deployment wichtig
sind.

---

## Was sich gegenüber dem Nachtrag geändert hat

| Nachtrag | Stand jetzt |
|---|---|
| Schritt 2: Codeumbau, etwa ein Arbeitstag | **erledigt**, anders gelöst, siehe unten |
| `gemini-2.5-flash` / `gemini-2.5-pro` | **ersetzt.** Beide werden abgeschaltet |
| `npm remove @anthropic-ai/sdk` | **nicht gemacht.** Beide Anbieter bleiben |
| `zod-to-json-schema` installieren | **nicht nötig.** Zod 4 kann das selbst |
| Belegprüfung zur Laufzeit (2.6) | **umgesetzt** |
| Deutsch mit Umlauten fordern (2.6) | **umgesetzt** |
| Schritt 1, 3, 4, 5, 6 | unverändert gültig |

Der verbleibende Aufwand liegt damit bei Schritt 1, 3, 4, 5, 6. Schritt 3
bleibt das Go/No-Go, daran ändert sich nichts.

---

## Korrektur 1: Die vorgeschlagenen Modelle werden abgeschaltet

`gemini-2.5-pro`, `gemini-2.5-flash` und `gemini-2.5-flash-lite` werden laut
Google frühestens am **16. Oktober 2026** abgeschaltet. Das sind gut vier Wochen
nach dieser Übergabe. Es gibt außerdem Berichte, dass `gemini-2.5-flash` schon
vor diesem Datum "This model is no longer available" liefert. Das ist ein
Forenbericht, keine bestätigte Ankündigung, aber der Termin selbst ist
dokumentiert.

Eingetragen ist stattdessen:

```
gemini-3.8-flash    Simulation und Bewertung
```

Allgemein verfügbar seit dem 2. September 2026.

**Abweichung von der geteilten Modellwahl:** Der Gedanke im Nachtrag ist
richtig, das teure Modell einmal am Ende und das günstige pro Zug. Nur gibt es
in der 3er-Reihe derzeit kein allgemein verfügbares Pro-Modell,
`gemini-3.1-pro-preview` ist Vorschau ohne kostenloses Kontingent. Deshalb
vorerst dasselbe Modell für beides. `MODEL_SIMULATION` und `MODEL_EVALUATION`
sind getrennt einstellbar, sobald sich das ändert.

**Was daraus dauerhaft folgt:** Diese Absätze veralten schneller als das
Projekt. Deshalb schlägt die App die Modellnamen jetzt selbst nach, statt sie zu
glauben:

```bash
npm run check
```

fragt die Modellliste beim Anbieter ab und meldet, wenn ein eingestellter Name
dort nicht existiert. Dasselbe tun `npm run smoke` vor dem ersten Gespräch und
`/api/health` im laufenden Betrieb. Ein Deployment, das an einem abgeschalteten
Modell scheitert, sagt das jetzt in Klartext statt mitten im Gespräch.

Alle Angaben zu Modellständen sind im September 2026 recherchiert. Bitte vor dem
Deployment einmal mit der aktuellen Modellseite abgleichen. `npm run check` ist
die verlässlichere Auskunft als dieses Dokument.

---

## Korrektur 2: `zod-to-json-schema` ist nicht nötig

Zod 4 bringt die JSON-Schema-Ausgabe mit:

```ts
z.toJSONSchema(schema, { reused: "inline" })
```

`reused: "inline"` setzt Verweise direkt ein und ersetzt damit das
`$refStrategy: "none"` aus dem Vorschlag. Das Projekt liegt auf Zod 4.5.4, eine
zusätzliche Abhängigkeit wäre eine Abhängigkeit ohne Gegenwert.

**Ein Punkt, der im vorgeschlagenen Konverter stillschweigend schiefgegangen
wäre:** Zod schreibt ein nullable-Feld als `type: ["string", "null"]`. Gemini
erwartet `type: "string"` plus `nullable: true`. Die vorgeschlagene `strip`
Funktion hätte das Array unverändert durchgereicht. Das Feld
`replay_from_turn` im Bewertungsschema ist genau so ein Feld.

Der Konverter liegt in `src/engine/providers/schema.ts` und übersetzt das
wirklich, statt es wegzulassen. Bei einem Vereinigungstyp wirft er einen Fehler
mit Klartext, statt stillschweigend den ersten Typ zu nehmen. Elf Tests decken
das ab, darunter einer gegen das echte Bewertungsschema der App.

---

## Warum der Umbau anders gelöst ist als vorgeschlagen

Der Nachtrag schlägt vor, `@anthropic-ai/sdk` zu entfernen und
`src/engine/client.ts` umzuschreiben. Das ist der schnellere Weg, und er ist
einwegig.

Dagegen spricht ein Satz aus dem Nachtrag selbst:

> Das größte bekannte Risiko dieses Projekts ist, dass die simulierte Figur zu
> nett bleibt und ihr verdeckter Zustand nicht fällt. Günstigere Modelle sind
> gefälliger, nicht strenger.

Das ist richtig, und genau deshalb ist Schritt 3 ein Go/No-Go. Fällt er negativ
aus, ist die naheliegendste Gegenmaßnahme ein Vergleich mit einem anderen
Modell, womöglich einem anderen Anbieter. Mit einem ersetzten Client wäre dieser
Vergleich ein zweiter Umbau, unter Zeitdruck, nach einem gescheiterten Test.

Deshalb:

```
src/engine/providers/types.ts       die Schnittstelle, zwei Methoden
src/engine/providers/gemini.ts      Gemini
src/engine/providers/anthropic.ts   Anthropic, weiterhin voll unterstützt
src/engine/providers/schema.ts      Zod nach Gemini-Schema
src/engine/providers/index.ts       Auswahl über AI_PROVIDER
```

`src/engine/simulation.ts` und `src/engine/evaluation.ts` kennen keinen Anbieter
mehr, sie rufen `provider()` auf. `src/engine/client.ts` ist entfallen.

Der Wechsel ist damit:

```
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=...
```

Kosten dieser Entscheidung, offen benannt: beide SDKs bleiben als Abhängigkeit,
etwa 400 Zeilen Code mehr, und eine Schnittstelle, die bei jeder neuen
Anbieterfunktion nachgezogen werden muss. Die Schnittstelle hat deshalb genau
zwei Methoden. Was sich nicht bei beiden sauber abbilden lässt, kommt nicht
hinein.

---

## Was aus dem Nachtrag übernommen wurde

**Sicherheitsfilter.** Umgesetzt wie vorgeschlagen, mit einer Erweiterung: der
Nachtrag prüft `SAFETY` und `RECITATION`. Das SDK kennt sieben sperrende
Abbruchgründe, darunter `PROHIBITED_CONTENT`, `BLOCKLIST` und `SPII`. Alle
sieben sind behandelt. `MAX_TOKENS` ist bewusst nicht dabei, das heißt zu lang,
nicht zurückgehalten, und der Text bis dahin ist brauchbar.

**Belegprüfung zur Laufzeit.** Der Punkt war berechtigt. Die Belegpflicht war
bisher nur auf Schemaebene erzwungen, also nur, dass das Feld gefüllt ist, nicht
dass der Inhalt im Transkript steht. `evaluateSession` prüft jetzt jeden Beleg,
fragt bei Fehlern genau einmal nach und benennt dabei die betroffenen Fälle, und
verwirft, was danach immer noch nicht standhält. Leerraum und typografische
Anführungszeichen werden vor dem Vergleich vereinheitlicht, inhaltliche
Abweichungen nicht. Sechs Tests decken das ab.

**Deutsch mit Umlauten.** In beiden Systemprompts ausdrücklich gefordert, samt
Verbot des Wechsels ins Englische.

**Tokenmessung.** `LOG_TOKENS=1` gibt Ein- und Ausgabetokens der Bewertung aus,
wie im Nachtrag vorgesehen.

---

## Was jetzt zu tun ist

Schritt 2 entfällt. Der Rest bleibt, in dieser Reihenfolge:

```
[ ] Schritt 1: Google-Projekt, Cloud Billing auf Paid Tier, Budget-Alarm,
    Key auf die Generative Language API begrenzt
[ ] npm install          (@google/genai ist neu in package.json)
[ ] npm run check        Verbindung, Wissensbasis, Modellnamen
[ ] Schritt 3: npm run smoke     <- das Go/No-Go
[ ] Schritt 4: Supabase, Region Frankfurt, seed über Session-Pooler
[ ] Schritt 5: Branch zusammenführen, Vercel, Laufzeiten prüfen
[ ] Schritt 6: /api/health, dann aufs Handy
```

Umgebungsvariablen auf Vercel:

| Variable | Wert |
|---|---|
| `DATABASE_URL` | Transaction-Pooler, Port 6543 |
| `GEMINI_API_KEY` | der neue Key |
| `APP_ACCESS_CODE` | frei gewählt, lang, nicht leer |
| `AI_PROVIDER` | `gemini`, optional, ist ohnehin der Standard |
| `MODEL_SIMULATION` | leer lassen |
| `MODEL_EVALUATION` | leer lassen |

Die beiden Modellvariablen sind bewusst leer. Der Standard steht im Code und
wird dort gepflegt. Ein in Vercel eingetragener Modellname überlebt den nächsten
Wechsel nicht, weil ihn niemand nachzieht.

---

## Stand der Prüfungen

```
npx tsc --noEmit           sauber
npm test                   155 Tests grün
python3 knowledge/validate.py   alle Querverweise auflösbar
npm run build              baut durch
npm run e2e                28 von 28
```

Was weiterhin **nicht** geprüft ist: die beiden Modellpfade gegen eine echte
API. Dafür fehlt in dieser Umgebung der Key, für Gemini wie für Anthropic.
`npm run smoke` ist die einzige belastbare Aussage darüber, ob das Produkt
funktioniert, und sie steht noch aus. Die Einschätzung aus dem Nachtrag gilt
unverändert: Funktionsumfang etwa 85 Prozent, Gewissheit eher 60.

---

## Nachtrag zu den offenen Punkten

Die sechs offenen Punkte am Ende des Nachtrags stimmen, mit einer Korrektur:
**acht** von siebzehn Personas tragen `assumption: true`, nicht sieben.

Erledigt ist Punkt 2 aus `HANDOVER.md` (AVV-Lage), sobald Cloud Billing aktiv
ist und der DPA dem Projekt zugeordnet wurde. Die Begründung im Nachtrag ist
übernommen, siehe E37 in `docs/01-entscheidungen.md`. Die Aussage zu den
EWR-Bedingungen ist nicht selbst geprüft und sollte vor einer Datenschutzangabe
nach außen belegt werden.
