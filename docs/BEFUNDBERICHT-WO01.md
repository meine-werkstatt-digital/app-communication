# Befundbericht WO-APP-COMMUNICATION-01

Stand: 23.12.2026. Basis: `main` bei `3a618eb`. Alles lokal, ohne Kosten, ohne
echten KI-Key, nur Testdaten.

## Kurz gesagt

Die App läuft und lässt sich in beiden Welten durchspielen. Die vorhandenen
Tests waren alle grün. Beim Durchgehen fanden sich trotzdem kleinere Fehler,
die jetzt behoben sind.

**Weiter offen ist die wichtigste Frage:** ob eine echte KI die Figur wirklich
ungeduldig werden lässt. Das lässt sich ohne bezahlten Key nicht prüfen.

## Testzahlen

| Prüfung | Vorher | Nachher |
|---|---|---|
| Unit-Tests | 242 von 242 | 252 von 252 |
| Browsertests (`e2e`) | 29 von 29 | 33 von 33 |
| Gesprächsweg (`e2e:gespraech`) | 14 von 14 | 15 von 15 |
| `knowledge/validate.py` | ohne Fehler | ohne Fehler |
| Typprüfung und Build | ohne Fehler | ohne Fehler |

`npm run check` und `npm run preflight` melden erwartungsgemäß zwei Fehler:
Fake-Anbieter und fehlender Zugangscode.

`npm run smoke` lief nicht gegen eine echte KI. Ein einziger Lauf im
kostenlosen Fake-Modus (`SMOKE_ALLOW_FAKE=1`) ergab wie vorgesehen
„NICHT BESTANDEN“.

## Was klappt

In beiden Welten im Browser durchgespielt: Szenario wählen, Gespräch,
Bewertung, Replay. Außerdem Missionen, Reflexion und Event-Vorbereitung. Keine
Browserfehler, kein seitliches Scrollen auf Handybreite.

Spracheingabe und Vorlesen: Die Schalter funktionieren. **Echtes Mikrofon und
echte Stimme konnten hier nicht geprüft werden.** Bitte auf dem Handy testen.

## Gefunden und behoben

| Was passierte | Wo |
|---|---|
| Eine „nicht gemachte“ Mission zählte als „Befürchtung nicht eingetreten“ und verfälschte die Kalibrierung | `src/lib/actions.ts`, `src/lib/calibration.ts` |
| Lehnte der Server einen Beitrag ab, war der getippte Text weg | `app/train/[sessionId]/chat.tsx` |
| Erneutes „Sprechen“ überschrieb das schon Erkannte | `app/train/[sessionId]/chat.tsx` |
| Die Anleitung im README scheiterte: `npm run seed` las die Datei `.env` nicht | `package.json` |
| Ein Replay-Knopf konnte auf eine unpassende Stelle zeigen (im Code gesehen) | `src/engine/evaluation.ts` |
| Englische Wörter in der Oberfläche (`low`, `user`, `limit`) | Startseite, Feedback |
| „2 Minute“, „1 aufgelöste Missionen“, „koennt“, „Annahme: Annahme:“ | Startseite, ein Szenario, neue Figurenliste |
| Sicherheitswarnungen in Paketen: Next.js und Datenbank-Bibliothek aktualisiert | `package-lock.json` |

Die Sprachausgabe der Figur (Teil B, Punkt 3) war **schon gebaut**. Nur die
Roadmap führte sie noch als offen.

## Neu gebaut

- [`LOKAL-STARTEN.md`](../LOKAL-STARTEN.md): Start in 5 Schritten. Schritte 3
  bis 5 sind aus einer sauberen Kopie geprüft, der Docker-Befehl nicht.
- Event-Vorbereitung: freiwilliges Feld „Wer ist da“. Reine Stichwortregel ohne
  KI. Die Zuordnung ist **meine Annahme**, die Seite zeigt, was sie erkannt hat.
- Figurenliste unter Daten, „Figuren durchgehen“. Antworten bleiben im Browser.
  Die Figuren selbst sind unverändert.

**Wichtig beim nächsten Update einer vorhandenen Datenbank:** einmal
`npm run seed` ausführen, sonst fehlt die neue Spalte.

## Nachbesserung

- **Replay zählte doppelt.** Der Fortschritt wird jetzt aus den vorhandenen
  Bewertungen neu berechnet. Ein Test im Gesprächsweg verhindert den Rückfall.
- **Automatische Prüfung bei GitHub** (`.github/workflows/ci.yml`): läuft bei
  jedem Push und Pull Request gegen `main`, ohne Keys und ohne Kosten. Die Datei
  liegt in einem Ordner mit Punkt, weil GitHub das so verlangt.

## Offen

1. **Replay entfernt die Bewertung.** Danach gilt der Tagesschritt „Feedback und
   ein Replay“ wieder als offen. Das Doppelzählen beim Fortschritt ist behoben.
2. **Löschsperre lässt sich umgehen** (im Code gesehen, nicht getestet): Text
   markieren und überschreiben oder ausschneiden.
3. **11 Paketwarnungen bleiben** (3 kritisch, 1 hoch, 7 mittel). Sie brauchen
   große Versionssprünge. Die kritischen betreffen das Testwerkzeug. Die hohe
   betrifft `postcss` innerhalb von Next.js.
4. **Eine Annahme-Figur schreibt „souveraen“** (`knowledge/personas.yaml:122`).
   Nicht geändert, weil diese Figuren auf deine Bestätigung warten.
5. **Ältere Dokumente sind veraltet**, zum Beispiel Testzahlen in
   `docs/09-mvp.md` und „7 von 10 Personas“ in der Roadmap (heute 8 von 17).
6. **Docker-Image** nach den Änderungen nicht gebaut.

## Für Felix

- **[ENTSCHEIDUNG] Bezahlter Gemini-Key.** Ohne ihn kein echtes Training und
  kein Rauchtest. `MEINE-TODOS.md` nennt einen Budgetalarm von etwa 20 Euro im
  Monat. Das ist eine Obergrenze zur Warnung, keine gemessene Zahl. Preise bitte
  bei Google prüfen.
- **[ENTSCHEIDUNG] Supabase und Vercel.** Tarife und Bedingungen bitte aktuell
  prüfen. Soweit ich weiß, ist der kostenlose Vercel-Tarif nicht für
  geschäftliche Nutzung gedacht, sicher bin ich nicht.
- **[ENTSCHEIDUNG] Obergrenze 20 Beiträge je Gespräch** behalten?
- **[ENTSCHEIDUNG] Replay:** Soll die alte Bewertung erhalten bleiben?
- **[ENTSCHEIDUNG] Große Paket-Updates** (Next.js 16, Vitest 5) als eigener
  Auftrag?
- **Zu tun:** die 8 Figuren durchgehen (etwa 15 Minuten).
