> **Veraltet seit 25.12.2026.** Beschreibt den Stand mit Supabase und Vercel. Beides
> gibt es nicht mehr (E78). Gültig ist [`HANDOVER.md`](HANDOVER.md).

# Deployment morgen: was du tust, was dein Entwickler tut

Für dich geschrieben, nicht für den Entwickler. Sein Dokument ist
`GEMINI-UMSTELLUNG.md`.

Dein Teil dauert etwa 45 Minuten und besteht aus zwei Dingen: einem Google-Key
und einer Entscheidung über 8 Personas. Alles andere ist Code und erledigt.

---

## Teil 1: Google-Key, 30 Minuten

Das kann nur jemand mit Zugriff auf dein Google-Konto. Deshalb du.

**1.1 Neues Projekt.** In Google AI Studio ein *neues* Projekt anlegen, nicht
nur einen zweiten Key im bestehenden. Sonst teilt sich die App das Ratenlimit
mit deiner n8n-Automatisierung, und eine Lastspitze dort erzeugt Fehler mitten
im Gesprächstraining.

**1.2 Abrechnung aktivieren.** Settings, Plan information, Cloud Billing für
dieses Projekt. Danach muss dort **Paid Tier** stehen.

Das ist kein Sparpunkt, sondern der Grund, warum die App überhaupt betreibbar
ist: auf der kostenlosen Stufe darf Google eingereichte Inhalte zur
Produktverbesserung verwenden, einschließlich menschlicher Prüfung. Die App
speichert Dating-Reflexionen und Geschäftskontakte.

**1.3 Budget-Alarm.** Etwa 20 Euro im Monat, mit Benachrichtigung. Die App ruft
das Modell bei jedem einzelnen Gesprächszug auf.

**1.4 Key anlegen.** Name `kommunikationstraining-prod`, eingeschränkt auf die
Generative Language API. Nicht per Chat oder Mail verschicken. Wenn doch, danach
rotieren.

**1.5 Zugangscode ausdenken.** Einen langen, den du dir merken kannst. Ohne ihn
wäre die App für jeden erreichbar, der die Adresse kennt.

Das gibst du deinem Entwickler: den Key und den Zugangscode. Dazu die beiden
Dokumente `GEMINI-UMSTELLUNG.md` und `HANDOVER.md`.

---

## Teil 2: Die 8 Personas bestätigen, 15 Minuten

Das ist der einzige inhaltliche Punkt, bei dem ich dir nicht helfen kann. 8 von
17 Trainingsfiguren beruhen auf meinen Annahmen über den Handwerksmarkt, nicht
auf Recherche. Du kennst diese Leute, ich nicht.

Geh die Liste durch und sag mir zu jeder nur: **stimmt, stimmt nicht, oder so
ähnlich aber anders.** Ein Satz reicht.

| # | Figur | Meine Annahme |
|---|---|---|
| 1 | Tischlermeister, 8 Mitarbeiter | Klassischer Betrieb, lange Tradition, wenig Digitalisierungsneigung |
| 2 | Dachdeckermeister, 15 Mitarbeiter | Volle Auftragsbücher plus Personalmangel sind die dominante Lage. Macht Wachstumsangebote unattraktiv |
| 3 | SHK-Betrieb, 25 Mitarbeiter | Hat schon Software gekauft, die niemand nutzt. Braucht ein anderes Gespräch als die unerfahrene Gruppe |
| 4 | Bauunternehmer, 40 Mitarbeiter | Der Geschäftsführer ist selten operativ, aber stark getaktet |
| 5 | Büroleitung im Familienbetrieb | Wer den Schmerz täglich erlebt, ist oft nicht entscheidungsbefugt |
| 6 | Nachfolger im Familienbetrieb | Offener für Neues, aber meist nicht entscheidungsbefugt |
| 7 | Obermeister einer Innung | Innungen und Kreishandwerkerschaften sind relevante Multiplikatoren |
| 8 | Spricht Dinge direkt an (Dating) | Wo direkte Absprachen Norm sind, wird Deutlichkeit erwartet |

**Die wichtigste ist Nummer 2.** Ich halte "Wir haben genug Arbeit" für den
zentralen Einwand, den du beherrschen musst. Wenn das falsch ist, trainiert die
App am eigentlichen Gespräch vorbei. Wenn es stimmt, ist der Rest Feinschliff.

Das blockiert das Deployment nicht. Die App läuft auch mit den Annahmen, sie
sind im Code als Annahmen markiert. Aber je früher du es sagst, desto weniger
trainierst du gegen falsche Figuren.

---

## Teil 3: Was dein Entwickler macht

Kurzfassung, damit du mitreden kannst. Sein Ablauf steht in
`GEMINI-UMSTELLUNG.md`.

1. `npm install`, dann `npm run check`. Das prüft Verbindung, Wissensbasis und
   ob die eingestellten Modellnamen beim Anbieter noch existieren.
2. **`npm run smoke`.** Das ist das Go/No-Go, siehe unten.
3. Supabase anlegen, Region Frankfurt, einmal `npm run seed`.
4. Branch nach `main` zusammenführen, auf Vercel deployen.
5. `/api/health` aufrufen, dann auf dem Handy installieren.

Umgebungsvariablen auf Vercel:

| Variable | Wert |
|---|---|
| `DATABASE_URL` | Transaction-Pooler aus Supabase, Port 6543 |
| `GEMINI_API_KEY` | dein Key aus Teil 1 |
| `APP_ACCESS_CODE` | dein Zugangscode aus Teil 1 |
| `CRON_SECRET` | ein langer Zufallswert, den der Entwickler erzeugt |
| `AI_PROVIDER` | `gemini` |

`MODEL_SIMULATION` und `MODEL_EVALUATION` bleiben **leer**. Der Standard steht
im Code und wird dort gepflegt. Ein in Vercel eingetragener Modellname überlebt
den nächsten Modellwechsel nicht, weil ihn niemand nachzieht.

---

## Der eine Punkt, der schiefgehen kann

`npm run smoke` spielt ein kurzes Gespräch gegen eine echte Figur und bewertet
es. Dabei ist eine Frage offen, und sie entscheidet über den Wert der App:

**Wird die simulierte Figur wirklich ungeduldig, oder bleibt sie nett?**

Der Rauchtest zeigt nach jedem Zug Interesse und Geduld der Figur. Bleiben beide
Werte konstant, obwohl bewusst schlecht gespielt wurde, trainierst du in einer
Welt ohne Konsequenzen. Dann ist die App hübsch und wertlos.

Das lässt sich nur am echten Modell beantworten, nicht vorher. Hier gab es
keinen Key.

Falls es schiefgeht, in dieser Reihenfolge:
1. Systemprompt schärfen, Temperatur senken.
2. Auf ein stärkeres Modell wechseln. Das ist jetzt ein Variablenwechsel, kein
   Umbau, weil der Anbieter austauschbar gebaut ist.
3. Falls beides nicht reicht: zurück zu mir mit dem Protokoll des Rauchtests.

---

## Was ich seit gestern gebaut habe

Alle sechs offenen Punkte deines Entwicklers, soweit sie ohne dich lösbar waren.

**Die Bewertung blockiert nicht mehr.** Vorher hielt der Browser die Anfrage
offen, bis das Modell fertig war, bis zu fünf Minuten. Auf dem Handy sah das
kaputt aus. Jetzt nimmt der Server den Auftrag an, antwortet sofort und arbeitet
im Hintergrund. Du darfst die Seite schließen, das Ergebnis ist beim nächsten
Aufruf da.

Nebeneffekt, der Geld spart: die App brauchte dadurch 300 Sekunden
Funktionslaufzeit, die es nur im Vercel-Pro-Tarif gibt. Jetzt reichen 60, also
der kostenlose Tarif.

**Der Gesprächsweg ist jetzt getestet.** Das war der einzige Teil der App, der
nie vollständig gelaufen ist, weil er einen API-Key brauchte. Dabei sitzt dort
die meiste Verdrahtung. Es gibt jetzt einen Testmodus ohne Modell, mit dem der
ganze Weg durchläuft: Gesprächszug, verdeckter Zustand, Ausstieg der Figur,
Bewertung, Belegprüfung. 12 Tests, alle grün.

Was das nicht beantwortet, ist weiterhin die Frage oben: ob ein echtes Modell
den Zustand ehrlich fallen lässt. Das bleibt der Rauchtest.

**Die Aufbewahrungsfrist läuft jetzt wirklich.** Vorher war sie ein Knopf, den
jemand drücken muss. Das ist keine Frist, sondern eine Absicht. Jetzt löscht ein
nächtlicher Lauf Rohtranskripte, die älter als 90 Tage sind. Bewertungen und
Kalibrierung bleiben, das ist ohnehin der Teil, der zählt.

**Die Figur lässt sich vorlesen.** Abschaltbar, standardmäßig aus. Anders als
bei der Spracheingabe verlässt dabei nichts dein Gerät. Fachlich ist das kein
Komfortmerkmal: wer mitliest, kann eine Antwort dreimal durchgehen, wer zuhört,
muss beim ersten Mal verstehen. Genau das ist die Fähigkeit, um die es geht.

**Eigentümerschaft wird geprüft.** War der letzte offene Sicherheitspunkt.
Folgenlos bei einem Nutzer, aber später nachzurüsten hätte bedeutet, jede
Abfrage der App noch einmal anzufassen.

---

## Was weiterhin offen ist, ehrlich

1. **Der Rauchtest.** Siehe oben. Das ist der einzige echte Vorbehalt.
2. **Die 8 Personas.** Braucht dich, nicht Code.
3. **Sechs von acht Trainingswelten fehlen.** Vorhanden sind Networking
   Business und Dating Social, also genau die zwei, die du zuerst wolltest.
   Smalltalk und der Rest kommen später.
4. **Supabase ist eine US-Gesellschaft.** Frankfurt löst die Frage des
   Speicherorts, nicht die des Zugriffs. Bewusste Abwägung, der Code läuft gegen
   jedes Standard-Postgres, ein Wechsel ist jederzeit möglich.

---

## Prüfstand

```
npx tsc --noEmit                sauber
npm test                        182 Tests grün
python3 knowledge/validate.py   alle Querverweise auflösbar
npm run build                   baut durch
npm run e2e                     29 von 29
npm run e2e:gespraech           12 von 12
npm run smoke                   STEHT AUS, braucht den Key
```
