# Kompetenzmodell und Skill Tree

Version 2, nach der Research-Phase.
Prinzip-IDs (P1 bis P20) verweisen auf `docs/04-evidence-map.md`.

## Grundstruktur

Vier Ebenen statt einer flachen Liste. Der wichtigste Unterschied zum ersten
Entwurf: **Zustand**, **Verhalten** und **Wahrnehmung** werden getrennt, weil
sie völlig unterschiedlich trainiert werden.

```
Ebene 0  Zustand        was in mir passiert       trainierbar nur durch Exposition
Ebene 1  Mechanik       was ich tue               trainierbar durch Simulation
Ebene 2  Wahrnehmung    was ich am anderen lese   trainierbar nur durch Kalibrierung
Ebene 3  Ziel-Skills    kontextspezifisch         bauen auf 0 bis 2 auf
```

---

## Ebene 0: Zustand

### Z1 Kontaktinitiative
Den ersten Schritt machen, bevor die Anspannung nachlässt.

**Warum wichtig:** Ist dieser Skill niedrig, sind alle anderen theoretisch.
**Trainiert durch:** Real-World Missions. Nicht durch Simulation.
**Belege:** P4, P6
**Anfänger:** eine geplante Kontaktaufnahme pro Woche in einer sicheren Situation
**Fortgeschritten:** mehrere spontane Kontaktaufnahmen pro Event
**Experte:** Kontaktaufnahme unabhängig von Tagesform und Statusgefälle
**Typischer Fehler:** auf den perfekten Moment warten
**Negativer Indikator:** ein Event verlassen, ohne jemanden angesprochen zu haben

### Z2 Ambiguitätstoleranz
Pausen, unklare Signale und Desinteresse aushalten, ohne zu überkompensieren.

**Warum wichtig:** Vermutlich der eigentliche Engpass. Überkompensation
(schneller reden, mehr fragen, sich rechtfertigen) ist der sichtbare Ausdruck.
**Trainiert durch:** Simulationen mit bewusst zähem Verlauf, Improv-Warm-ups
**Belege:** P17
**Negativer Indikator:** eine Pause sofort mit einer neuen Frage füllen

---

## Ebene 1: Gesprächsmechanik

Diese Skills sind kontextunabhängig und werden in allen Trainingswelten trainiert.

### M1 Einstieg
Einen Erstkontakt herstellen, der für beide Seiten geringen Einsatz hat.

**Anfänger:** Kontextfrage ("Bist du zum ersten Mal hier?")
**Fortgeschritten:** Beobachtung plus Öffnung, die eine Antwort attraktiv macht
**Experte:** Einstieg passend zu Energie, Gruppenkonstellation und Anlass
**Typischer Fehler:** ein Einstieg, der eine Ja- oder Nein-Antwort erzwingt
**Positiver Indikator:** die andere Person antwortet mit mehr als einem Satz
**AI-Simulation:** ja, gut simulierbar
**Bewertung:** Öffnet die Eröffnung einen Anschluss oder schließt sie ihn?

### M2 Aufnehmen und Weiterführen
Auf das reagieren, was tatsächlich gesagt wurde, statt auf das nächste geplante
Thema.

**Warum wichtig:** Der zentralste Einzelskill im Modell. Das war im ersten
Entwurf eine Vermutung und ist jetzt der am besten belegte Befund im Feld.
Er erzeugt auch das gefürchtete Interview-Gefühl, wenn er fehlt.
**Belege:** P1, P2
**Anfänger:** eine Nachfrage zum zuletzt Gesagten
**Fortgeschritten:** das emotional aufgeladene Wort aufgreifen, nicht das faktische
**Experte:** so weiterführen, dass Verstehen spürbar wird, ohne es zu behaupten
**Typischer Fehler:** eine Antwort erhalten und dann ein unverbundenes neues
Thema starten
**Negativer Indikator:** Boomerasking, also Frage stellen, antworten lassen und
sofort selbst antworten, ohne auf die Antwort einzugehen
**Bewertung:** maschinell aus dem Transkript messbar. Erste zuverlässig
automatisierbare Dimension.

### M3 Fragen kalibrieren
Offen gegen geschlossen, faktisch gegen persönlich, und wann Tiefe zumutbar ist.

**Belege:** P1, P3, P18
**Anfänger:** offene statt geschlossene Fragen
**Fortgeschritten:** eine persönliche Frage früher stellen als es sich anfühlt
**Experte:** Fragen gleichmäßig verteilen statt als Checkliste abzuarbeiten
**Typischer Fehler:** zu lange oberflächlich bleiben
**AI-Simulation:** ja

### M4 Selbstoffenbarung
Etwas von sich preisgeben, ohne zu monologisieren.

**Warum wichtig:** Das Interview-Gefühl entsteht meist nicht durch zu viele
Fragen, sondern durch zu wenig Eigenanteil. Ein Gespräch aus reinen Fragen ist
ein Verhör, egal wie gut die Fragen sind.
**Belege:** P2, P12
**Faustregel, nicht Gesetz:** ungefähr ausgeglichener Redeanteil
**Typischer Fehler:** Boomerasking als vermeintlich höflicher Mittelweg
**Bewertung:** Redeanteil ist maschinell messbar, Qualität nicht

### M5 Geschichten
Ein Erlebnis in unter 60 Sekunden so erzählen, dass ein Anknüpfungspunkt entsteht.

**Teilskill:** eine Geschichte so beenden, dass der andere andocken kann
**Typischer Fehler:** die Geschichte als abgeschlossene Leistung erzählen

### M6 Leichtigkeit und Humor
**Status: im MVP nicht bewertet.**
Brooks führt Levity als eine von vier Säulen, aber die Bewertbarkeit durch ein
Sprachmodell in einer Textsimulation ist zu unzuverlässig. Kommt zurück, wenn
Voice existiert. Siehe `docs/04-evidence-map.md`, Teil 3.

### M7 Beenden
Ein Gespräch aktiv und freundlich beenden, bevor es ausläuft.

**Warum wichtig:** Nur rund 15,6 Prozent der Gespräche enden, wenn jemand es
will. Auf einem Event mit drei Stunden und mehreren Zielgesprächen ist das ein
direkter Hebel.
**Belege:** P9
**Anfänger:** überhaupt aktiv beenden statt auslaufen lassen
**Fortgeschritten:** beenden und dabei einen Anschluss setzen
**Experte:** beenden, ohne dass es wie Abwendung wirkt

---

## Ebene 2: Wahrnehmung

### W0 Kalibrierung
Vorhersagen, wie eine soziale Situation ausgeht, und diese Vorhersage mit der
Realität abgleichen.

**Warum wichtig:** Neu aufgenommen nach der Recherche. Drei unabhängige
Forschungslinien sagen dasselbe: Die Vorhersagen über soziale Situationen sind
das eigentliche Problem, nicht die Fähigkeiten. Der Nutzer unterschätzt, wie
sehr er gemocht wird, überschätzt die Ablehnungswahrscheinlichkeit massiv und
unterschätzt, wie gut ein tiefes Gespräch ankommt. Der Wirkmechanismus der
Exposition ist die Erwartungsverletzung.
**Belege:** P3, P4, P5, P6
**Trainiert durch:** Vorhersage vor jeder realen Mission, Realität danach,
Differenz sichtbar machen
**Diese Fähigkeit stand weder im ursprünglichen Briefing noch im ersten Entwurf.**

### W1 Unsicherheit reduzieren statt Signale raten
Früher hieß dieser Skill "Interesse lesen". Umbenannt und umgebaut.

**Warum:** Menschen erkennen tatsächliches Flirten schlecht, und Anziehung zu
einer konkreten Person ist nicht vorhersagbar. Ein Training in Signalerkennung
würde die Kalibrierung eher verschlechtern.
**Belege:** P13, P14
**Trainiert wird stattdessen:** eine Frage oder ein Vorschlag, der Klarheit
schafft, statt Deutung von Körpersprache

**Trainingsform (E15, präzisiert durch E27):** Zwei Dinge werden getrennt.

*Signale deuten* wird nicht in der Simulation trainiert. Ein Sprachmodell kann
echte Signale nicht darstellen, jedes Deutungstraining wäre Übung an Fiktion.
Stattdessen läuft es über die Reflexionsschleife: eigene Einschätzung eintragen,
später das tatsächliche Ergebnis, Differenz über Zeit. Insoweit ist W1 ein
Spezialfall von W0.

*Unsicherheit auflösen* wird in der Simulation trainiert. Eine Frage zu
formulieren, die Klarheit schafft, ist reine Sprache. Die Figur
`per_ds_gemischte_signale` bleibt mehrdeutig, solange geraten wird, und
antwortet klar, sobald gefragt wird.

### W2 Grenzen erkennen und annehmen
Erkennen, wann ein Nein ein Nein ist, auch höflich verpackt, und sauber
aussteigen, ohne Groll und ohne Nachverhandlung.

**Warum wichtig:** Kein Nebenaspekt der Dating-Welt, sondern ein eigener Skill
mit eigenen Übungen. Gilt für Business genauso: Der Geschäftsführer, der
"schicken Sie mir mal was" sagt, sagt meistens nein.
**Negativer Indikator:** nach einem Nein den Vorschlag umformulieren und erneut
anbringen

### W3 Rahmen lesen
Erkennen, welche Art Gespräch gerade läuft: praktisch, emotional oder sozial.

**Warum wichtig:** Aneinander vorbeireden entsteht meist daraus, dass zwei
Menschen unterschiedliche Gesprächsarten führen. Erklärt zähe Gespräche besser
als Technikmangel.
**Belege:** P11

---

## Ebene 3: Ziel-Skills

### Business und Networking
| ID | Skill | Belege |
|---|---|---|
| **B1** | Business Transition: Übergang vom persönlichen zum geschäftlichen Gespräch | P11, P18 |
| **B2** | Discovery: ein geschäftliches Problem freilegen, ohne zu verhören | P18, P19 |
| **B3** | Positionierung: in 15 Sekunden erklären, was man macht, so dass eine Rückfrage kommt | P16 |
| **B4** | Abschluss und Follow-up: Kontaktdaten, Folgetermin, konkreter nächster Schritt | P20 |
| **B5** | Statusgefälle: mit ranghöheren, bekannten oder zeitgedrängten Personen sprechen | P16 |

**Wichtiger Zusammenhang:** B2 Discovery ist im Kern M2 mit geschäftlichem
Inhalt. Wer im Alltagsgespräch keine gute Anschlussfrage findet, findet sie im
Verkaufsgespräch erst recht nicht. Discovery zu trainieren, während M2 schwach
ist, ist verschwendete Zeit.

### Dating und soziale Situationen
| ID | Skill | Belege |
|---|---|---|
| **D1** | Flirtenden Rahmen setzen: signalisieren, dass dies kein rein freundliches Gespräch ist, in einer Form, die leicht abzulehnen ist | P13 |
| **D2** | Explizite Kommunikation: Wünsche, Grenzen und Rahmen direkt aussprechen und direkt danach fragen | P15 |
| **D3** | Vorschlag machen: einen konkreten nächsten Schritt anbieten bei beidseitigem Interesse | P14 |

Alle drei sind seit dem Ausbau der Welt dating_social mit Szenarien, Personas
und Bewertungskriterien ausgestattet und werden bewertet.

**Was in dieser Welt ausdrücklich nicht bewertet wird:** ob die Figur anbeißt.
Das ist keine Leistung des Nutzers. Bewertet werden Klarheit, Ablehnbarkeit und
der Umgang mit einem Nein.

**Anmerkung zu D2:** In sex-positiven Kontexten ist explizite Aushandlung die
Norm, nicht die Ausnahme. Das ist gleichzeitig der **am besten trainierbare
Teil des gesamten Dating-Bereichs**, weil er rein sprachlich ist. Ein
Sprachmodell kann Anziehung nicht simulieren, ein Aushandlungsgespräch sehr wohl.

---

## Abhängigkeiten

```
W0 Kalibrierung ──────────► Z1 Kontaktinitiative ──────► M1 Einstieg
    (vorgelagert                                             │
     vor allem anderen)                                      ▼
                                        M2 Aufnehmen und Weiterführen
                                                  ◄── der Engpass
                                    │             │              │
                                    ▼             ▼              ▼
                              M3 Fragen    M4 Selbst-      M5 Geschichten
                                           offenbarung
                                    └─────────────┼──────────────┘
                                                  ▼
                                    W3 Rahmen lesen / W1 Unsicherheit
                                                  │
                            ┌─────────────────────┼──────────────────┐
                            ▼                     ▼                  ▼
                     B1 Business            D1 Flirtrahmen      M7 Beenden
                        Transition               │
                            │                    ▼
                            ▼               D2 Explizite
                     B2 Discovery              Kommunikation
                            │                    │
                            ▼                    ▼
                     B3 Positionierung      D3 Vorschlag
                            │
                            ▼
                     B4 Follow-up

Querliegend, wirken auf alles:  Z2 Ambiguitätstoleranz, W2 Grenzen
```

---

## Änderungen gegenüber Version 1

**Neu:**
- W0 Kalibrierung, als der Ebene 0 vorgelagerte Fähigkeit
- Boomerasking als benannter, maschinell messbarer Negativindikator unter M2

**Umgebaut:**
- W1 hieß "Interesse lesen", heißt jetzt "Unsicherheit reduzieren statt Signale
  raten". Grund: P13, P14
- D1 bis D3 rücken zusammen mit Schwerpunkt auf explizite Kommunikation

**Aus dem MVP entfernt:**
- M6 Humor als bewerteter Skill. Nicht zuverlässig durch ein Sprachmodell in
  einer Textsimulation beurteilbar

**Bestätigt:**
- M2 bleibt der zentrale Engpass. Vermutung wurde zum bestbelegten Befund
- M7 Beenden ist wichtiger als zunächst angenommen

---

## Getroffene Entscheidungen mit Wirkung auf dieses Modell

Alle drei zuvor offenen Punkte sind entschieden. Siehe
`docs/01-entscheidungen.md`, E14 bis E16.

- **E14** Scores existieren, sind aber eingeklappt und tragen ihre Datenbasis.
  Wirkung: keine, das Modell bleibt unverändert. Betrifft nur die Darstellung.
- **E15** Signalerkennung wird an realen Fällen trainiert, nicht in der
  Simulation. Wirkung: W1 bleibt im Modell, wechselt die Trainingsform und wird
  zu einem Spezialfall von W0.
- **E16** Kein eigener Smalltalk-Modus, aber Szenarien ohne geschäftliches Ziel
  innerhalb der bestehenden Welten. Wirkung: keine auf das Modell. Die Skills
  M1 bis M7 werden identisch trainiert, nur in weiteren Szenariokontexten.

Das Kompetenzmodell gilt damit als **final**.
