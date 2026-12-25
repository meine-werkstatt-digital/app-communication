# Trainingsmethodik

Lernpsychologie, auf dieses Produkt angewandt.
Prinzip-IDs verweisen auf `docs/04-evidence-map.md`.

---

## Die vier Trainingsformen und was sie können

| Form | Trainiert | Kann nicht | Evidenzlage |
|---|---|---|---|
| **AI-Simulation** | Formulierungen, Fragearten, Übergänge, Struktur | echten Zeitdruck, echte Reaktionen, Nonverbales | **schwach**, siehe unten |
| **Replay** | dieselbe Stelle mit Korrektur wiederholen | mehr als das, was die Simulation kann | E1 im Simulationstraining der Medizin |
| **Real-World Mission** | Kontaktinitiative, Angstabbau, echte Kalibrierung | nichts, was Reflexion braucht | E2 (Sandstrom), E1 (Wenn-Dann-Pläne) |
| **Kalibrierungsschleife** | realistische Vorhersagen über soziale Situationen | Fertigkeiten im engeren Sinn | E1 (Craske), E1 (Liking Gap) |

**Der wichtigste Vorbehalt des ganzen Projekts:** Für die AI-Simulation gibt es
derzeit keine belastbare Evidenz, dass sie Gesprächsfähigkeiten in die reale
Welt überträgt. Ein direkter Vergleich in der medizinischen Ausbildung fand,
dass ein LLM-Chatbot gut für selbstgesteuertes, wiederholbares Üben war, das
Peer-Rollenspiel aber **besser für menschzentrierte Kommunikation**.

Konsequenz: Die App darf nicht simulationszentriert sein. Die Simulation ist ein
Zulieferer für die reale Welt, nicht der Trainingsort.

---

## Feedback-Design

Aus P8 folgen harte Regeln.

### Regel 1: Feedback zielt auf die Aufgabe, nie auf die Person
Nie: "Du bist schwach in Empathie."
Immer: "An dieser Stelle im Transkript ist Folgendes passiert."

Jede Feedback-Aussage muss ein wörtliches Zitat aus dem Transkript enthalten.
Ohne Beleg keine Aussage.

### Regel 2: Die drei Fragen, in dieser Reihenfolge
1. Wo willst du hin? (das Ziel dieser Session, vorher festgelegt)
2. Wie läuft es? (eine konkrete Stelle, wörtlich zitiert)
3. Was ist der nächste Schritt? (**eine** Sache, nicht drei)

### Regel 3: Maximal drei Dimensionen pro Session
Ausgewählt nach Szenario und Trainingsziel. Alles andere wird gemessen, aber
nicht gezeigt.

### Regel 4: Keine Zahlen im sichtbaren Session-Feedback
Entscheidung E14. Zahlen werden berechnet und gespeichert, erscheinen aber nicht
im Feedbacktext. Sie sind aufklappbar, erst ab einer Mindestzahl von Sessions
pro Dimension, und tragen immer ihre Datenbasis sichtbar mit
("Basis: 3 Gespräche, wenig belastbar").

Der problematische Mechanismus aus P8 ist die Aufmerksamkeitslenkung auf die
Person **im Moment der Rückmeldung**. Eine Zahl, die bewusst aufgeklappt werden
muss, lenkt in diesem Moment nicht.

### Regel 5: Unsicherheit ausweisen
Wenn die Datenbasis eine Aussage nicht trägt, sagt das System das.
"Basis: 3 Gespräche, wenig belastbar" statt einer erfundenen Trendlinie.

---

## Real-World Missions

### Pflichtformat: Wenn-Dann
Aus P7. Nicht "sprich diese Woche jemanden an", sondern:

> "Wenn ich morgen die Messehalle betrete, dann frage ich die erste Person an
> der Garderobe, ob sie zum ersten Mal hier ist."

Die App erzwingt bei der Eingabe drei Felder: **Auslöser**, **Ort**, **Handlung**.
Ohne alle drei wird die Mission nicht gespeichert.

### Kalibrierungsschleife
Aus P3 bis P6. Jede Mission hat drei Zeitpunkte.

**Vorher (Vorhersage):**
- Wie wahrscheinlich blockt die Person ab? (Prozent)
- Wie unangenehm wird das? (1 bis 10)
- Was befürchtest du konkret?

**Nachher (Realität):**
- Was ist tatsächlich passiert?
- Wie unangenehm war es? (1 bis 10)
- Ist die Befürchtung eingetreten?

**Danach (Differenz):**
Die App zeigt beide Werte nebeneinander und den Verlauf über alle Missionen.

Das ist der Wirkmechanismus der Exposition nach dem inhibitorischen Lernmodell:
Gelernt wird durch Erwartungsverletzung, nicht durch Angstabbau während der
Übung. Deshalb muss die Erwartung vorher ausgesprochen werden.

### Progression
Missionen steigen in Schwierigkeit, aber nicht linear. Nach P10 ist abgestufte
Schwierigkeit mit Wiederholung wirksamer als stetiger Anstieg.

| Level | Beispiel |
|---|---|
| 1 | drei Menschen freundlich grüßen |
| 2 | einen Fremden nach etwas fragen |
| 3 | ein kurzes Gespräch beginnen |
| 4 | eine Anschlussfrage stellen und dabei bleiben |
| 5 | ein fünfminütiges Gespräch führen |
| 6 | auf einem Event drei neue Personen kennenlernen |
| 7 | ein Gespräch natürlich auf Business lenken |
| 8 | Kontaktdaten austauschen und einen Folgetermin vorschlagen |

Analog für soziale und Dating-Situationen, mit W2 (Grenzen annehmen) als
gleichwertigem Erfolgskriterium: Eine Mission gilt auch dann als erfolgreich,
wenn ein Nein sauber angenommen wurde.

---

## Trainingsloop, 15 Minuten täglich

| Minuten | Baustein | Zweck |
|---|---|---|
| 2 | Kalibrierung und Warm-up | Vorhersage zur letzten Mission auflösen, kurze Improv-Übung |
| 8 | AI-Simulation | ein Szenario, 10 bis 20 Züge |
| 3 | Feedback plus ein Replay | genau eine Stelle noch einmal |
| 2 | Real-World Mission | Wenn-Dann formulieren, Vorhersage abgeben |

Das Warm-up nutzt Improv-Prinzipien (P17), weil deren Wirkung auf
Unsicherheitsintoleranz belegt ist und sie ohne Partner funktionieren.

**Umgesetzt:** 10 Übungen in `knowledge/warmups.yaml`, Auswahl deterministisch
nach Datum. Alle sind laut zu sprechen, nicht zu tippen: eine getippte
Sprechübung trainiert dasselbe Falsche wie eine reine Textsimulation.

Der Tagesablauf steht als Liste mit Zustand auf dem Dashboard und hakt ab, was
heute schon passiert ist. Siehe E29.

---

## Auswahl der nächsten Übung

Nach P10: abgestufte Schwierigkeit, wiederholtes Üben, verteiltes Üben,
Interaktivität, Rückmeldung.

Praktisch heißt das im MVP eine einfache Regel, kein Algorithmus:

1. Gibt es eine offene Real-World Mission? Dann hat deren Skill Vorrang.
   Das passende Szenario, das am längsten zurückliegt, kommt zuerst (E70).
2. Gibt es einen Skill, der in den letzten drei Sessions wiederholt auffiel?
   Dann diesen, aber in einem **anderen** Szenario (Interleaving).
3. Sonst: der Skill mit dem längsten Abstand seit der letzten Übung (Spacing).

Kein Machine Learning, keine Empfehlungs-Engine. Zwanzig Zeilen Regeln plus
ein gelegentlicher Coach-Aufruf reichen für einen Nutzer.

---

## Was die Simulation können muss, damit sie nicht schadet

Sprachmodelle sind auf Zugewandtheit optimiert. Eine simulierte Person wirkt
fast immer interessiert, fängt schwache Übergänge auf und blitzt nicht ab. Dann
trainiert der Nutzer in einer Welt ohne Ablehnung, und seine reale Kalibrierung
wird **schlechter**.

Gegenmaßnahmen, verbindlich:

1. **Verdeckter Zustand, der fallen kann.** Interesse, Geduld, Wärme und
   Gesprächsbereitschaft werden pro Zug aktualisiert und können sinken.
2. **Gespräche dürfen abbrechen.** Unter einem Schwellwert beendet die Figur das
   Gespräch. Das muss passieren können.
3. **Nicht gewinnbare Szenarien.** Ein Anteil der Simulationen ist per Design
   nicht zu gewinnen. Die Person will nicht reden. Die richtige Antwort ist,
   das zu erkennen und sauber auszusteigen. Das ist unangenehm und deshalb
   wichtig.
4. **Zeitdruck im Textmodus.** Sichtbare Antwortzeit, kein Löschen des bereits
   Getippten. Ohne das trainiert der Nutzer Aufsätze.

---

## Was bewusst nicht gemacht wird

- **Keine Musterantworten vor dem eigenen Versuch.** Siehe Entscheidung E11.
- **Kein Punktesystem.** Siehe E9.
- **Keine Bewertung von Humor im MVP.** Nicht zuverlässig beurteilbar.
- **Keine Aussage darüber, ob eine reale Person Interesse hatte.** Siehe
  `docs/04-evidence-map.md`, Teil 3.
