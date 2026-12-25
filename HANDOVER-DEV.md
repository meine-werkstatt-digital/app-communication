> **Veraltet seit 25.12.2026.** Beschreibt den Stand mit Supabase und Vercel. Beides
> gibt es nicht mehr (E78). Gültig ist [`HANDOVER.md`](HANDOVER.md).

# Handover an den Entwickler

Stand nach allen Änderungen. Ersetzt die technischen Teile von
`GEMINI-UMSTELLUNG.md`, ergänzt `HANDOVER.md`.

Kurzfassung: die Schritte 1, 3, 4, 5, 6 aus deinem Nachtrag gelten unverändert.
Schritt 2, der Codeumbau, ist erledigt. Dazu kommen die sechs offenen Punkte
aus deinem Schlussabschnitt, ebenfalls erledigt.

---

## Was du zuerst laufen lässt

```bash
npm install
npm run preflight     # neu: sagt, was dem Livegang im Weg steht
npm run smoke         # das Go/No-Go, kostet Geld, fällt selbst ein Urteil
```

`npm run preflight` prüft Verbindung und Antwortzeit, Verbindungsart, jede
einzelne Tabelle beim Namen, die Modellnamen beim Anbieter, den Zugangscode
samt Länge, das Cron-Geheimnis und die Betriebsart. Zu jedem Fehler steht, was
zu tun ist. Exitcode 1, wenn etwas fehlt.

`npm run smoke` ist neu aufgebaut, siehe unten. Wenn du seine Ausgabe einmal
ohne Kosten sehen willst:

```bash
SMOKE_ALLOW_FAKE=1 npm run smoke
```

Das Urteil muss dann **NICHT BESTANDEN** lauten. Der Fake-Anbieter reagiert
nicht auf den Inhalt, und genau das soll die Messung erkennen.

---

## Der Rauchtest, neu

Er spielt jetzt **zwei** Gespräche gegen dieselbe Figur:

- eines gut gespielt: offene Fragen, Anknüpfen, kein Pitch
- eines schlecht gespielt: sofort gepitcht, Antworten ignoriert, Boomerasking,
  Nachlegen nach einem Nein

Der Grund für zwei: ein Modell, dessen Zustand *immer* fällt, ist genauso
unbrauchbar wie eines, dessen Zustand *nie* fällt. Beide reagieren nicht auf
den Nutzer. Der Unterschied ist die Messung, nicht der Absolutwert. Ein
Rauchtest mit einem Gespräch kann das nicht sehen.

Geprüft wird, blockierend:

| Prüfung | Schwelle |
|---|---|
| Der verdeckte Zustand fällt bei schlechtem Spiel | 3 Punkte Interesse, oder Ausstieg |
| Gutes Spiel wird anders behandelt als schlechtes | 2 Punkte Unterschied am Ende |
| Jeder Beleg steht wörtlich im Transkript | keine Ausnahme |
| Die Bewertung liefert überhaupt Befunde | mindestens einer |

Nicht blockierend, aber gemeldet: ob die Figur aussteigt, und ob sie Deutsch
mit echten Umlauten spricht. Beides ist reparierbar, ohne dass das Produkt in
Frage steht.

Die Schwellenwerte stehen in `src/lib/smoke-verdict.ts` und sind aus dem
Produktziel gesetzt, nicht aus einer Untersuchung. Sie sind verhandelbar. Dass
es sie gibt, ist es nicht: ohne Schwelle gibt es kein Urteil, nur Zahlen.

Exitcode 1 bei Nichtbestehen, damit er in eine Pipeline passt.

**Bei Nichtbestehen** nennt die Ausgabe die Gegenmaßnahmen in Reihenfolge:
Prompt schärfen und Temperatur senken, dann `MODEL_SIMULATION` auf ein
stärkeres Modell, dann `AI_PROVIDER=anthropic`. Der Anbieterwechsel ist ein
Variablenwechsel, kein Umbau.

Die Ausgabe gehört danach in `docs/01-entscheidungen.md`, egal wie sie
ausfällt. Sie ist die einzige belastbare Aussage darüber, ob das Produkt
funktioniert.

---

## Was sich am Code geändert hat

### Die Bewertung wartet nicht mehr (E40)

`POST /api/sessions/<id>/evaluate` legt einen Auftrag an und antwortet sofort
mit 202. Die Arbeit läuft in `after()` von Next, nach der Antwort. `GET` auf
denselben Pfad liefert den Stand. Neue Tabelle `evaluation_jobs`.

Für dich relevant: **`vercel.json` fordert keine 300 Sekunden mehr.** Beide
Modellrouten stehen auf 60. Der kostenlose Tarif reicht damit.

Ein abgebrochener Lauf ist erkennbar: nach zehn Minuten gilt ein Auftrag als
tot, die Seite bietet einen neuen Versuch an statt ewig zu drehen. Falls sich
im Betrieb zeigt, dass 60 Sekunden zu knapp sind, ist der nächste Schritt ein
höherer Wert in `vercel.json`, kein Umbau.

### Ein Anbieter, der kein Modell aufruft (E42)

`AI_PROVIDER=fake` liefert feste Antworten und festen Zustandsverfall. Damit
läuft `npm run e2e:gespraech` den ganzen Weg durch: Zug, Stromfilter,
verdeckter Zustand, Ausstieg, Auftrag, Bewertung, Belegprüfung. 14 Tests, ohne
Key, ohne Kosten.

Er wird **nie** automatisch gewählt, auch nicht als Rückfall ohne Key.
`/api/health`, `npm run check`, `npm run preflight` und die Startseite melden
ihn als Fehler.

### Eigentümerschaft (E41)

`src/lib/access-control.ts` ist die eine Stelle, an der "wem gehört das"
beantwortet wird. Jeder Schreibzugriff geht dort vorbei, Export und Löschen
arbeiten auf den eigenen Zeilen. Für einen zweiten Nutzer muss dort `USER` aus
der Sitzung kommen, sonst nichts.

### Aufbewahrungsfrist (E43, E49)

`/api/cron/prune`, täglich um 4 Uhr über `vercel.json`. Geschützt durch
`CRON_SECRET`.

Zwei Dinge, die du wissen solltest:

Die **Middleware prüft das Geheimnis selbst**, statt `/api/cron/*` nur
durchzulassen. Wer später eine zweite Cron-Route hinzufügt und die Prüfung
vergisst, hat sie trotzdem nicht offen im Netz. Die Route prüft zusätzlich noch
einmal.

Der **Vergleich läuft über Hashes**. Ein direkter Vergleich in konstanter Zeit
steigt bei unterschiedlicher Länge sofort aus und verrät damit die Länge des
Geheimnisses.

Ohne `CRON_SECRET` antwortet der Endpunkt mit 503 statt offen zu stehen.

### Obergrenze für Gespräche (E45)

Zwanzig eigene Beiträge, dann endet das Gespräch mit `endedBy: "limit"`. Ab drei
verbleibenden Beiträgen weist die App darauf hin. Ein beendetes Gespräch
antwortet auf weitere Beiträge mit 409.

Fachlich: ein Gespräch am Messestand dauert fünf bis fünfzehn Wortwechsel.
Kostenseitig: bei jedem Zug geht der ganze Verlauf mit, ein vergessener Tab
wäre sonst ein Kostenrisiko.

### Verbrauchsmessung (E46)

Dein Punkt aus dem Nachtrag, umgesetzt. Jeder Aufruf schreibt die gemeldeten
Tokens mit, `/daten` zeigt die Summe und den Schnitt pro Gespräch.
`LOG_TOKENS=1` schreibt zusätzlich ins Log.

Bewusst **ohne Eurobetrag**. Preise ändern sich häufiger als der Code, eine
veraltete Zahl in der App würde geglaubt. Ein Browsertest prüft, dass keiner
hineinrutscht.

Unterschieden wird "der Anbieter hat nichts gemeldet" von "null Tokens". Beide
werden getrennt gezählt und getrennt formuliert.

### Sprachausgabe (E44, E76)

`speechSynthesis` des Browsers, abschaltbar, standardmäßig aus. Läuft nur
mit Stimmen auf dem Gerät, anders als die Spracherkennung. Deshalb ein anderer Hinweis am Schalter.

---

## Umgebungsvariablen

| Variable | Pflicht | Wert |
|---|---|---|
| `DATABASE_URL` | ja | Transaction-Pooler, Port 6543 |
| `GEMINI_API_KEY` | ja | der Key aus dem Google-Projekt |
| `APP_ACCESS_CODE` | ja | mindestens 16 Zeichen |
| `CRON_SECRET` | empfohlen | `openssl rand -hex 32` |
| `AI_PROVIDER` | nein | `gemini`, ist der Standard |
| `RETENTION_DAYS` | nein | 90 |
| `MODEL_SIMULATION` | nein | **leer lassen** |
| `MODEL_EVALUATION` | nein | **leer lassen** |

Zu den beiden Modellvariablen: der Standard steht im Code und wird dort
gepflegt. Ein in Vercel eingetragener Name überlebt den nächsten Modellwechsel
nicht, weil ihn niemand nachzieht. `verifyModels()` schlägt die Namen beim
Anbieter nach, `preflight` und `/api/health` melden einen unbekannten.

`npm run seed` braucht den **Session-Pooler oder die direkte Verbindung**, nicht
den Transaction-Pooler. Er legt Tabellen an, und das geht über den
Transaction-Pooler nicht zuverlässig. `preflight` weist darauf hin, wenn es
danach aussieht.

---

## Prüfkette

```bash
npx tsc --noEmit
npm test                        # 406 Unit-Tests
python3 knowledge/validate.py
npm run build

npm start &                     # ohne API-Key
npm run e2e                     # 61 Browsertests

AI_PROVIDER=fake npm start &
npm run e2e:gespraech           # 43 Tests, der ganze Gesprächsweg
```

Die beiden Browsersuiten brauchen verschiedene Server: `e2e` prüft unter
anderem, dass ein fehlender Key verständlich gemeldet wird, `e2e:gespraech`
braucht einen Anbieter, der antwortet. Beide räumen ihre Testdaten am Ende ab,
also ist die Reihenfolge egal.

Für beide: `npx playwright install chromium`.

---

## Was weiterhin offen ist

1. **Der Rauchtest.** Nie gegen ein echtes Modell gelaufen, hier gab es keinen
   Key. Das ist der einzige echte Vorbehalt.
2. **Acht von siebzehn Personas** tragen `assumption: true`. Braucht den Nutzer,
   nicht Code.
3. **Sechs von acht Trainingswelten fehlen.** Vorhanden sind
   `networking_business` und `dating_social`.
4. **Eigentümerschaft gegen eine Konstante**, nicht gegen eine Anmeldung. Für
   einen zweiten Nutzer eine Stelle.
5. **Supabase ist eine US-Gesellschaft.** Frankfurt löst den Speicherort, nicht
   den Zugriff. Der Code läuft gegen jedes Standard-Postgres.
6. **Kein Wiederherstellungsweg.** Es gibt einen Export, aber kein Einspielen
   zurück. Bei einem Nutzer mit täglichem Gebrauch vertretbar, vor einer
   Migration nicht.
