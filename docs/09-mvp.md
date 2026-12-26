# MVP

> **Historisch.** Seit E89 läuft das Training ohne KI-Simulation.

**Status: gebaut.** 38 Unit-Tests, 9 Browsertests, alle grün. Simulation und
Bewertung sind noch nie gegen die echte API gelaufen, siehe Abschnitt am Ende.


## Die Leitfrage

> Was ist die kleinste Version dieser Anwendung, mit der innerhalb weniger Tage
> bereits sinnvoll trainiert werden kann?

## Antwort: sechs Bausteine

### 1. Session-Start
Eine Frage: "Was steht an?"
Auswahl aus vier bis sechs vorbereiteten Situationen plus Freitext ("Morgen
Unternehmertag"). Daraus wählt das System Szenario und Persona.

**Keine Skill-Auswahl durch den Nutzer.** Das System entscheidet, welche
Fähigkeit trainiert wird.

### 2. AI-Rollenspiel, textbasiert
Gestreamt, mit verdecktem Persona-Zustand, der fallen kann.
Ziel: 10 bis 20 Züge, etwa 8 Minuten.
Sichtbare Antwortzeit, kein Löschen bereits getippten Texts.
Ein Teil der Szenarien ist per Design nicht gewinnbar.

### 3. Feedback auf genau drei Dimensionen
Szenariospezifisch. Struktur pro Dimension:
was funktioniert hat, eine konkrete Stelle mit wörtlichem Zitat, das Prinzip
dahinter, ein konkreter nächster Schritt.

Keine Zahlen im sichtbaren Text. Werte werden berechnet und sind aufklappbar,
sobald genug Sessions vorliegen, immer mit sichtbarer Datenbasis.
Entscheidung E14.

### 4. Replay ab markierter Stelle
Die Evaluation markiert ein bis zwei Momente. Der Nutzer klickt, spielt ab da
neu, das System reagiert neu.

Nach aktuellem Stand die stärkste Einzelfunktion des Konzepts.

### 5. Real-World Mission
Am Ende jeder Session genau eine Aufgabe für die nächsten 48 Stunden.
Pflichtformat Wenn-Dann mit Auslöser, Ort und Handlung.
Direkt danach die Vorhersage: Ablehnungswahrscheinlichkeit, erwartete
Unannehmlichkeit, konkrete Befürchtung.

### 6. Reflexion und Kalibrierungsauflösung
Nach der realen Mission ein kurzes Formular: was ist passiert, wie unangenehm
war es tatsächlich, ist die Befürchtung eingetreten.
Die App zeigt Vorhersage und Realität nebeneinander.

---

## Was ausdrücklich nicht in den MVP kommt

- alle acht Trainingswelten (nur Networking und Business, darin aber auch
  neutrale Szenarien ohne geschäftliches Ziel, siehe E16)
- Skill-Tree-Oberfläche
- Punkte, Badges, Achievements
- Voice
- Skill-Verlaufsdiagramme
- Musteralternativen ("solide, gut, sehr stark")
- Event-Preparation als eigener Modus
- Spaced-Repetition-Scheduler
- Multi-User, öffentliche Profile, Community, Leaderboards
- native Apps, Avatare, VR, Videoanalyse
- Dutzende Agenten

---

## Abweichungen vom ursprünglichen MVP-Vorschlag

Der ursprüngliche Vorschlag war: Trainingsziel wählen, Szenario wählen,
AI-Rollenspiel, Feedback, Replay, Skill-Verlauf.

**Hinzugefügt: Real-World Mission plus Kalibrierung.**
Sie standen im Briefing (Abschnitte 14 und 15), aber nicht im MVP-Vorschlag.
Sie sind der wichtigste Teil und gleichzeitig der billigste. Eine App, die nur
simuliert, trainiert darin, mit einer App zu reden.

**Entfernt: Skill-Verlauf.**
Ein Verlaufsdiagramm nach drei Sessions ist Rauschen mit einer Linie darüber.
Kommt in Version 2, wenn Daten existieren.

**Entfernt: Skill- und Szenarioauswahl durch den Nutzer.**
Wer wählt, wählt das, was er ohnehin kann.

---

## Erfolgsmaßstab

Nicht "die App funktioniert". Sondern:

> Werden nach vier Wochen mehr und bessere reale Gespräche geführt als vorher?

**Hauptmetrik: Anzahl abgeschlossener Real-World Missions.**
Nicht Anzahl der Sessions. Wenn eine Woche lang simuliert, aber keine reale
Mission abgeschlossen wurde, spricht die App das an, statt weitere Sessions
anzubieten.

Empfehlung: Vor dem Bauen eine Zielzahl festlegen.

---

## Risiken

Die fünf Wege, auf denen eine technisch gute App entsteht, ohne dass sich die
Kommunikationsfähigkeit verbessert.

### R1: Schreiben statt Sprechen trainieren
**Das größte Risiko.** Tippen erlaubt unbegrenztes Nachdenken, Löschen,
Umformulieren. Genau die drei Dinge, die in einem echten Gespräch nicht gehen.
Das Ergebnis wäre: bessere Fähigkeit, gute Antworten zu **konstruieren**,
unveränderte Fähigkeit, sie **rechtzeitig zu produzieren**. Also Gefühl von
Fortschritt ohne Fortschritt.

**Gegenmaßnahme:** Antwortzeit ab dem MVP sichtbar, kein Löschen, Voice als
nächster Schritt. Der Nachweis kommt aus den Real-World Missions.

### R2: Die KI ist zu nett
Sprachmodelle sind auf Zugewandtheit optimiert. Ohne Gegenmaßnahme trainiert
der Nutzer in einer Welt ohne Ablehnung, und die reale Kalibrierung wird
schlechter statt besser.

**Gegenmaßnahme:** verdeckter Zustand, der fallen kann. Abbrechende Gespräche.
Nicht gewinnbare Szenarien.

### R3: Feedback, das nicht wirkt oder schadet
In über einem Drittel der Fälle verschlechtert Feedback die Leistung,
insbesondere wenn es auf die Person zielt statt auf die Aufgabe.

**Gegenmaßnahme:** Feedback immer an einer konkreten Transkriptstelle
festmachen, nie an der Person. Zahlen sind eingeklappt und tragen ihre
Datenbasis sichtbar mit. Entscheidung E14.

### R4: Die Simulation ist überzeugend, aber falsch
Ein Sprachmodell hat kein Wissen darüber, wie eine echte Person in einer echten
Bar reagiert, sondern darüber, wie über solche Szenen geschrieben wird.
Die Gefahr ist, eine Fiktion zu trainieren, die sich real anfühlt.

Am größten im Dating-Bereich, am kleinsten im Sales-Bereich.

**Gegenmaßnahme:** Simulation für Übergänge, Fragen und Formulierungen. Nicht
für "Wie hätte sie reagiert?". Die App sagt an geeigneter Stelle ausdrücklich:
"Das kann ich nicht simulieren."

### R5: Der Trainingsaufwand ersetzt das Training
Sechs Wochen Skill-Tree bauen fühlt sich besser an als einmal einen Fremden
auf einer Messe anzusprechen.

**Gegenmaßnahme:** Hauptmetrik sind reale Missionen, nicht Sessions.

### R6: Pseudo-Präzision
Wenn die App Zahlen ausgibt, werden sie geglaubt, auch wenn sie aus einem
einzigen Gespräch stammen.

**Gegenmaßnahme:** Zahlen erst ab einer Mindestzahl an Datenpunkten, mit
sichtbarer Unsicherheit.

---

## Übergreifender Vorbehalt

Es gibt derzeit **keine belastbare Evidenz**, dass LLM-Rollenspiel
Gesprächsfähigkeiten in die reale Welt überträgt. Das Feld ist zu jung.
Ein direkter Vergleich in der medizinischen Ausbildung fand das Peer-Rollenspiel
für menschzentrierte Kommunikation überlegen.

Deshalb ist der MVP nicht simulationszentriert. Die Simulation ist ein Zulieferer
für die reale Welt.


---

## Was tatsächlich geprüft ist

| Bereich | Wie geprüft | Ergebnis |
|---|---|---|
| Metriken (Anschlussfragen, Boomerasking, Redeanteil, Selbstoffenbarung) | 16 Unit-Tests | grün |
| Kalibrierungsauswertung inklusive Unsicherheitsangabe | 4 Unit-Tests | grün |
| Streamfilter für den verdeckten Zustand | 14 Unit-Tests, Chunkgrößen 1 bis 64 | grün |
| Aufbereitung der Messwerte für die Bewertung | 4 Unit-Tests | grün |
| Missionen anlegen, Pflichtformat, Auflösen | Browsertest | grün |
| Reflexion mit Rolle statt Name | Browsertest | grün |
| Szenarienauswahl, Sessionstart, Gesprächsansicht | Browsertest | grün |
| Verständliche Meldung bei fehlendem API-Key | Browsertest | grün |
| Zugangscode: Umleitung, falscher Code, Cookie httpOnly | manuell mit curl | grün |
| **Simulation gegen die echte API** | **nicht geprüft** | kein Key in der Entwicklungsumgebung |
| **Bewertung gegen die echte API** | **nicht geprüft** | dito |

Für die beiden offenen Punkte gibt es `npm run smoke`. Das Skript führt ein
kurzes Gespräch gegen die Persona "Dachdecker, ausgelastet", zeigt nach jedem
Zug den verdeckten Zustand, bewertet das Gespräch und prüft am Ende, ob jeder
Beleg wörtlich im Transkript steht.

Drei Dinge sind dabei besonders zu beobachten:

1. **Fällt der Zustand tatsächlich?** Wenn Interesse und Geduld über vier Züge
   nicht sinken, ist die Simulation zu nett und Risiko R2 ist real.
2. **Sind die Zitate echt?** Erfundene Belege wären der schwerste mögliche
   Fehler der Feedback-Engine, weil sie das ganze Prinzip aushebeln.
3. **Beendet die Figur das Gespräch, wenn sie soll?** Das Skript zeigt es an.
