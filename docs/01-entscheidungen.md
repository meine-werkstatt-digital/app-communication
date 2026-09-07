# Entscheidungslog

Zweck: Damit wir dieselbe Diskussion nicht zweimal führen.
Jede Entscheidung mit Begründung, Alternative und Status.

Status-Werte: **entschieden**, **Default** (von Claude gesetzt, jederzeit
widerrufbar), **offen** (braucht eine Entscheidung des Nutzers).

---

## Vom Nutzer entschieden

### E1: Text zuerst, Voice später. **entschieden**
Der MVP ist textbasiert. Voice kommt als zweiter Schritt, nicht als
Wunschliste.

Konsequenz für die Architektur: Jeder Gesprächszug speichert von Anfang an
`modality` und `response_time_ms`. Voice wird damit später ein zusätzlicher
Eingabekanal, kein Umbau.

Begleitmaßnahme: Weil Tippen unbegrenztes Nachdenken erlaubt und echte
Gespräche nicht, bekommt der Textmodus eine sichtbare Antwortzeit und keine
Möglichkeit, bereits Getipptes zu löschen. Ohne das trainiert der Nutzer
Aufsätze statt Gespräche.

### E2: Cloud in der EU. **entschieden**
Datenbank und Deployment in einer EU-Region. Grund: Nutzung vom Smartphone
unterwegs ist der eigentliche Anwendungsfall ("kurz vor dem Event nochmal
10 Minuten üben"). Eine reine Lokalinstallation kann das nicht.

Alternative war: rein lokal, ohne Cloud-Datenbank. Verworfen wegen fehlender
mobiler Nutzbarkeit.

Offener Punkt: Die AVV- und Datenlokalisierungslage beim AI-Anbieter ist noch
nicht geprüft. Muss vor der Implementierung geklärt werden.

### E3: Reihenfolge der Trainingswelten. **entschieden**
1. Networking und Business
2. Dating und Social
3. Smalltalk

### E4: Trainingsumfang 15 Minuten täglich. **entschieden**
Daraus folgt der Daily Loop statt langer Wochenend-Sessions:
2 Minuten Kalibrierung und Warm-up, 8 Minuten Simulation, 3 Minuten Feedback
und ein Replay, 2 Minuten Real-World Mission.

---

## Von Claude gesetzte Defaults

### E5: 8 bis 10 Kern-Skills, nicht 25. **Default**
Ein Modell mit 25 Skills erzeugt pro Session Bewertungen, von denen die meisten
statistisch bedeutungslos sind. Verfeinerung später, wenn Daten existieren.

### E6: Maximal 3 bewertete Dimensionen pro Session. **Default**
Ausgewählt nach Szenario und aktuellem Trainingsziel. Ein Feedback mit
17 Punkten wird überflogen, nicht umgesetzt.

### E7: Single-User im Betrieb, Multi-User im Schema. **Default**
Überall `user_id`, aber keine Registrierung, keine Rollen, kein Billing.
Kostet jetzt fast nichts und spart später eine Migration.

### E8: Deutsch in der App, Englisch im Code. **Default**
Trainiert wird für deutschsprachige Events. Ein auf Englisch trainierter
Gesprächseinstieg hilft dort nicht.

### E9: Minimale Gamification. **Default**
Streak plus Level pro Skill, sonst nichts. Keine Punkte, Badges, Trophäen.
Punktesysteme belohnen App-Nutzung, nicht Verhaltensänderung.

### E10: Keine deutschsprachige Ratgeberliteratur als Quelle. **Default**
Die Recherche hat im deutschsprachigen Smalltalk-Segment überwiegend
Selfpublishing ohne Quellenbasis gefunden, teilweise mit explizitem
Manipulationsframing. Die Wissensbasis bleibt englischsprachig, die App bleibt
deutschsprachig.

### E11: Musteralternativen erst nach dem eigenen Replay-Versuch. **Default**
Der ursprüngliche Wunsch war, nach wichtigen Momenten mehrere Antwortqualitäten
zu zeigen ("solide, gut, sehr stark"). Risiko: Der Nutzer lernt Sätze auswendig.
Der Replay ist die bessere Version derselben Idee, weil die Alternative selbst
produziert werden muss. Musteralternativen daher nur nachgelagert, nie vorher.

### E12: Real-World Missions im Wenn-Dann-Format, erzwungen. **Default**
Nicht "sprich diese Woche jemanden an", sondern "wenn ich morgen die Messehalle
betrete, dann frage ich die erste Person an der Garderobe X".
Grundlage: Implementierungsintentionen, Meta-Analyse über 94 Tests, d = 0.65.
Die App erzwingt das Format bei der Eingabe.

### E13: Kalibrierungsschleife vor und nach jeder realen Mission. **Default**
Vorher eine konkrete Vorhersage ("Wie wahrscheinlich blockt die Person ab?
Wie unangenehm wird das, 1 bis 10?"), nachher die Realität, dann die Differenz.
Grundlage: Liking Gap, Sandstrom-Interventionsstudie, inhibitorisches
Lernmodell der Expositionstherapie (Lernen entsteht durch Erwartungsverletzung,
nicht durch Angstabbau).

Diese Funktion stand weder im ursprünglichen Briefing noch in der ersten
Produktskizze. Sie ist nach aktuellem Stand die wirksamste Einzelfunktion
im gesamten Konzept und trivial zu bauen.

---

## Offen: braucht eine Entscheidung des Nutzers

Der Nutzer hat den drei folgenden Vorschlägen widersprochen, ohne zu
präzisieren, welchem. Bis zur Klärung gelten sie als **nicht entschieden**.
Das Kompetenzmodell in `docs/05-kompetenzmodell.md` ist an diesen drei Stellen
entsprechend markiert.

### O1: Keine Scores im Session-Feedback. **offen**
**Vorschlag Claude:** Kein "Empathie: 6 von 10". Zahlen nur in der
Langzeitansicht, aggregiert über viele Sessions, mit Unsicherheitsangabe.

**Begründung:** Meta-Analyse mit 607 Effektstärken aus 23.663 Beobachtungen:
Feedback wirkt im Mittel positiv (d = .41), verschlechtert die Leistung aber in
über einem Drittel der Fälle. Der bekannte Mechanismus: Sobald Feedback auf die
**Person** zielt statt auf die **Aufgabe**, kippt es. Eine Punktzahl pro
Fähigkeit ist per Definition Feedback auf Personenebene. Bei jemandem, der in
sozialen Situationen ohnehin unsicher ist, kann eine App, die jeden Abend eine 6
vergibt, aktiv schaden.

**Gegenargument:** Ohne Zahlen fehlt ein Fortschrittsgefühl, und der Nutzer hat
ein Bewertungssystem ausdrücklich gewünscht.

**Möglicher Kompromiss:** Zahlen existieren, sind aber standardmäßig
eingeklappt. Sichtbar nur auf Klick, und nur ab einer Mindestzahl von Sessions,
mit ausgewiesener Datenbasis ("Basis: 3 Gespräche, wenig belastbar").

### O2: Kein Training im Lesen von Flirtsignalen. **offen**
**Vorschlag Claude:** "Flirtsignale besser verstehen" entfällt als trainierbarer
Skill in der Simulation. Ersetzt durch: Unsicherheit sprachlich reduzieren,
explizit kommunizieren, Ablehnung robust annehmen.

**Begründung:** In zwei Studien wurde Nicht-Flirten zuverlässiger erkannt als
Flirten, Menschen übersehen tatsächliches Flirten also regelmäßig. Zusätzlich
ist die Anziehung zu einer konkreten Person mit über 100 erhobenen Merkmalen
und Machine Learning vorab praktisch nicht vorhersagbar. Ein Sprachmodell hat
kein Wissen darüber, wie eine echte Person reagiert, sondern nur darüber, wie
über solche Szenen geschrieben wird. Ein Training, das Signalerkennung übt,
würde die Kalibrierung eher verschlechtern als verbessern.

**Gegenargument:** Der Nutzer hat es ausdrücklich gewünscht, und die Fähigkeit
ist real relevant.

**Möglicher Kompromiss:** Signalerkennung wird trainiert, aber ausschließlich
gegen reale Daten aus der Reflexionsschleife, nicht in der Simulation. Also:
"Du hast damals eingeschätzt X, tatsächlich passiert ist Y." Das ist
Kalibrierung an echten Fällen statt Mustererkennung an Fiktion.

### O3: Kein eigener Smalltalk-Modus. **offen**
**Vorschlag Claude:** Die Gesprächsmechanik (Einstieg, Anschlussfragen,
Selbstoffenbarung, Beenden) wird innerhalb der Networking-Szenarien trainiert.
Keine separate Trainingswelt "Smalltalk".

**Begründung:** Der Nutzer hat Smalltalk selbst ans Ende der Prioritätenliste
gesetzt. Zusätzlich legt die Forschung nahe, dass die Fixierung auf
oberflächliche Anfangsgespräche selbst ein Fehler ist: Menschen unterschätzen
systematisch, wie gut tiefere Gespräche ankommen, und bevorzugen sie im
Nachhinein.

**Gegenargument:** Nicht jede Situation ist ein Business-Event. Ein neutraler
Übungsraum ohne geschäftliches Ziel könnte den Einstieg erleichtern.

**Möglicher Kompromiss:** Kein eigener Modus, aber Szenarien ohne Business-Ziel
innerhalb der bestehenden Welten (Kaffeeschlange, Nachbartisch, Pause).

---

## Noch nicht behandelt

- Wahl des konkreten Tech-Stacks (Hypothese in `docs/07-architektur.md`)
- Datenschutzarchitektur im Detail
- AVV-Lage beim AI-Anbieter
- Aufbewahrungsfristen für Rohtranskripte
