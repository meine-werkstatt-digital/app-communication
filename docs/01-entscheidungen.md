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

### E11: Musteralternativen erst nach dem eigenen Replay-Versuch. **Default, ersetzt durch E89**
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

## Nachträglich entschieden (ursprünglich offen)

Zu diesen drei Punkten gab es Widerspruch gegen den ersten Vorschlag von Claude.
In allen drei Fällen wurde der Kompromiss gewählt.

### E14: Scores existieren, sind aber standardmäßig eingeklappt. **entschieden**

**Regelung:**
- Das Textfeedback nach einer Session enthält **keine Zahlen**. Es bleibt
  zitatbasiert: Beobachtung, wörtlicher Beleg, ein nächster Schritt.
- Zahlen werden im Hintergrund berechnet und gespeichert.
- Sie sind sichtbar, wenn der Nutzer sie aufklappt. Nicht vorher.
- Sie erscheinen erst ab einer Mindestzahl von Sessions pro Dimension.
- Jede Zahl trägt sichtbar ihre Datenbasis, zum Beispiel
  "Basis: 3 Gespräche, wenig belastbar".

**Warum dieser Kompromiss trägt:** Der problematische Mechanismus ist die
Aufmerksamkeitslenkung auf die Person **im Moment der Rückmeldung**. Eine Zahl,
die man bewusst aufklappen muss, lenkt in diesem Moment nicht. Der
Fortschrittseindruck bleibt erhalten, das Risiko aus P8 wird entschärft.

**Verworfene Alternativen:** Volle Scores direkt nach jeder Session (genau das
Format, dessen Risiko belegt ist). Gar keine Zahlen (ursprünglicher Vorschlag
Claude, verworfen wegen fehlendem Fortschrittsgefühl).

**Umsetzungspflichten:**
- `evaluations` bekommt ein optionales numerisches Feld
- `skill_progress.confidence` steuert die Sichtbarkeit
- Die UI braucht einen Zustand "Datenbasis reicht nicht"

### E15: Signalerkennung wird trainiert, aber nur an realen Fällen. **entschieden**

**Regelung:**
- In der Simulation wird **nicht** trainiert, Interesse zu erkennen. Ein
  Sprachmodell kann Interesse einer echten Person nicht valide darstellen.
- Trainiert wird stattdessen gegen die eigenen Reflexionen: Der Nutzer trägt
  bei einer realen Begegnung seine Einschätzung ein, später das tatsächliche
  Ergebnis. Die App zeigt die Differenz und über Zeit das Muster.
- Damit ist Signalerkennung ein Spezialfall von W0 Kalibrierung, nicht ein
  eigener Simulationsskill.

**Warum dieser Kompromiss trägt:** Die Fähigkeit wird trainiert, aber am
richtigen Material. Menschen erkennen tatsächliches Flirten schlecht (P13), und
Anziehung ist vorab nicht vorhersagbar (P14). Kalibrierung an echten Fällen kann
das verbessern, Mustererkennung an Fiktion würde es verschlechtern.

**Verworfene Alternativen:** Signalerkennung in der Simulation trainieren
(Risiko: der Nutzer lernt, was ein Sprachmodell für Interesse hält). Ganz
streichen (ursprünglicher Vorschlag Claude).

**Umsetzungspflichten:**
- `reflections` bekommt Felder für Einschätzung und tatsächliches Ergebnis
- Eine eigene Auswertungsansicht "Einschätzung gegen Realität"
- Skill W1 bleibt im Modell, wechselt aber die Trainingsform

### E16: Kein eigener Smalltalk-Modus, aber neutrale Szenarien. **entschieden**

**Regelung:**
- Keine separate Trainingswelt "Smalltalk".
- Innerhalb der bestehenden Welten gibt es Szenarien **ohne geschäftliches
  Ziel**: Kaffeeschlange, Nachbartisch, Raucherecke, Pause zwischen zwei
  Vorträgen, Warteschlange an der Garderobe.
- Diese Szenarien trainieren dieselben Skills M1 bis M7, nur ohne den Druck,
  auf Business kommen zu müssen.

**Warum dieser Kompromiss trägt:** Niedrigere Einstiegshürde für die
Gesprächsmechanik, ohne eine zweite Welt mit eigenen Personas und
Bewertungskriterien pflegen zu müssen.

**Verworfene Alternativen:** Eigene Trainingswelt (mehr Pflegeaufwand). Nur
Business-Event-Szenarien (ursprünglicher Vorschlag Claude, verworfen weil nicht
jede Übungssituation geschäftlich sein sollte).

**Umsetzungspflicht:**
- `scenarios` bekommt ein Feld `has_business_goal` (bool)
- Mindestens vier neutrale Szenarien in der ersten Wissensbasis

---

## Beim Bauen des MVP getroffen

### E17: Postgres überall, keine eingebettete Ausweichdatenbank. **entschieden**
*Überholt durch E78: D1 statt Postgres. Der Grundsatz gilt weiter, lokal und im Netz läuft dieselbe Datenbank.*

Erst war für die lokale Entwicklung PGlite vorgesehen (Postgres als WebAssembly,
ohne Serverinstallation). Das wurde verworfen.

**Auslöser:** Server Actions schrieben scheinbar nicht in die Datenbank. Die
Vermutung war, dass Next.js Actions und Seiten getrennt bündelt und PGlite,
das nur einen Zugriff pro Verzeichnis verträgt, dadurch zwei Instanzen bekommt.

**Ehrliche Korrektur:** Diese Vermutung war falsch. Die eigentliche Ursache war
ein alter Serverprozess, der noch auf dem Testport lief. Der Wechsel auf
Postgres wurde trotzdem behalten, aber aus einem anderen Grund als dem, der ihn
ausgelöst hat.

**Warum er trotzdem bleibt:** Ein zweiter Datenbankpfad bedeutet zwei
Verhalten, zwei Fehlerbilder und Tests, die nicht das prüfen, was später läuft.
PGlite hatte zusätzlich beim harten Beenden eines Prozesses sein
Datenverzeichnis beschädigt.

**Preis:** Vor dem ersten Start wird eine Postgres-Datenbank gebraucht. Bei
Neon oder Supabase sind das wenige Minuten.

### E18: Der verdeckte Zustand reist im Antworttext mit. **entschieden**
Die Figur gibt ihren Zustand in einem Block am Ende ihrer Antwort aus, den der
Server abschneidet, bevor der Text den Browser erreicht.

**Alternativen:** Strukturierte Ausgabe für die ganze Antwort (dann ist kein
Textstreaming mehr möglich) oder ein zweiter Modellaufruf pro Zug (verdoppelt
Latenz und Kosten).

**Absicherung:** Der Filter hält genau so viele Zeichen zurück, wie ein
angefangener Tag lang sein könnte, plus abschließenden Leerraum. Getestet mit
Chunkgrößen von 1 bis 64 Zeichen. Fällt der Block aus, bleibt der vorherige
Zustand stehen.

### E19: Kein Löschen im Eingabefeld, sichtbare Antwortzeit. **entschieden**
Rücktaste und Entfernen sind im Gesprächsfeld deaktiviert, die Zeit seit dem
letzten Beitrag läuft sichtbar mit und färbt sich ab 20 Sekunden.

**Begründung:** Tippen erlaubt unbegrenztes Nachdenken, Löschen und
Umformulieren. Genau die drei Dinge, die ein echtes Gespräch nicht erlaubt.
Ohne diese Einschränkung trainiert der Nutzer Aufsätze statt Gespräche
(Risiko R1 in `docs/09-mvp.md`).

**Bekannter Nachteil:** Tippfehler bleiben stehen. Das ist gewollt.

### E20: Zugangscode statt Authentifizierung. **entschieden**
*Geändert durch E81: ohne Code bleibt die App geschlossen.*

Ein Code in `APP_ACCESS_CODE`, gesetzt als httpOnly-Cookie. Keine Registrierung,
keine Rollen, kein Passwort-Reset. Ein Nutzer braucht nicht mehr. Leerer Wert
schaltet den Schutz ab, was nur lokal sinnvoll ist.

### E21: Bewertung startet nicht automatisch. **entschieden**
Nach dem Gespräch steht ein Knopf, kein automatischer Lauf. Die Bewertung ist
der teuerste Aufruf der App. Wer ein Gespräch abbricht, soll dafür nicht zahlen.

---

### E22: Die Szenarienauswahl ist eine Regel, kein Modellaufruf. **entschieden**
Drei Kriterien in fester Reihenfolge: offene Mission, dann wiederholt
auffälliger Skill in einem anderen Szenario als zuletzt, dann längster Abstand
seit der letzten Übung. Das zuletzt gespielte Szenario wird nie direkt
wiederholt, und die Begründung steht sichtbar über dem Vorschlag.

**Warum keine Modellentscheidung:** Bei einem Nutzer und wenigen Dutzend
Datenpunkten hätte ein Modell nichts, worauf es schließen könnte. Eine Regel
ist nachvollziehbar, kostenlos, testbar und funktioniert ohne Key.

### E23: Fortschritt ist ein laufender Mittelwert mit Belastbarkeitsangabe. **entschieden**
Unter drei bewerteten Gesprächen zeigt die App keinen Wert, sondern sagt, dass
die Datenlage nicht reicht. Zwischen drei und sieben steht "wenig belastbar"
dabei. Alles Kompliziertere wäre bei dieser Datenmenge Pseudo-Präzision.

### E24: Event Preparation Mode ohne Modellaufruf. **entschieden**
Welche Fähigkeiten vor einem Unternehmertag zählen, hängt am Veranstaltungstyp,
nicht an der Tagesform eines Sprachmodells. Die Zuordnung von Typ zu
Fähigkeiten steht in `src/lib/eventprep.ts`.

**Ausdrücklich als Annahme gekennzeichnet:** Die Zuordnung stammt aus dem
Kompetenzmodell und der Beschreibung der Veranstaltungstypen, nicht aus einer
Untersuchung. Sie ist im Code so markiert.

Jede Erinnerung auf der Vorbereitungsseite trägt sichtbar ihre
Prinzip-Referenz, damit nachvollziehbar bleibt, woher sie kommt.

---

### E25: Export und Löschung sind gebaut, nicht vertagt. **entschieden**
Unter `/daten`: Export als JSON, Löschung von Gesprächsverläufen älter als
90 Tage, vollständiges Löschen aller eigenen Daten.

**Warum nicht später:** Die App sammelt Reflexionen über reale Gespräche,
Dating-Erfahrungen und geschäftliche Kontakte. Wer solche Daten sammelt, muss
sie herausgeben und löschen können, bevor sie sich ansammeln, nicht danach.

**Details:** Das vollständige Löschen verlangt ein getipptes Bestätigungswort,
weil ein Knopf allein für eine nicht rückgängig zu machende Handlung zu leicht
zu treffen ist. Die Wissensbasis bleibt stehen, sonst wäre die App danach leer
statt zurückgesetzt. Die Löschung alter Verläufe lässt Bewertungen und
Kalibrierung unangetastet: dort steckt der Trainingswert, im Wortlaut nicht.

**Offen:** Die Löschung nach Frist ist ein Knopf, kein Zeitplan.

---

### E26: Stemmer statt roher Wortvergleich in der Bezugserkennung. **entschieden**
Die Anschlussfragenquote und die Boomerasking-Erkennung hängen daran, ob ein
Beitrag sich auf den vorherigen bezieht. Der rohe Wortvergleich scheiterte im
Deutschen an Beugung und Komposita.

**Messung vorher und nachher:** An 16 Fällen aus Handwerksgesprächen erkannte
die alte Fassung weniger als die Hälfte, die neue alle 16. Alle Fälle stehen
als Tests in `src/engine/__tests__/metrics.test.ts`, positive wie negative.

**Umsetzung:** Leichter Stemmer, der nur Flexionsendungen streicht, keine
Ableitungen. "Zeitung" bleibt "Zeitung" und wird nicht zu "Zeit". Umlaute
werden auf den Grundvokal abgebildet, damit Plural mit Umlaut zusammenfällt.
Dazu eine Kompositumsregel: ein Grundwort ab fünf Zeichen zählt als Bezug,
"Familienbetrieb" und "Betrieb" gehören zusammen, "Haus" und "Maus" nicht.

**Bewusste Grenze:** Das bleibt Wortform, nicht Bedeutung. Wer mit anderen
Worten auf dasselbe eingeht, wird weiterhin nicht erkannt.

---

### E27: W1 wird doch in der Simulation trainiert, aber anders. **entschieden, mit Vorbehalt**

**Achtung, das berührt eine Entscheidung des Nutzers (E15) und ist deshalb
ausdrücklich zu prüfen.**

E15 lautete: Signalerkennung wird nur an realen Fällen trainiert, nie in der
Simulation. Beim Bau der Welt dating_social wurde klar, dass darin zwei
verschiedene Dinge stecken:

| | in der Simulation |
|---|---|
| Signale **deuten** ("wirkt sie interessiert?") | bleibt ausgeschlossen |
| Unsicherheit **auflösen** ("ich frage nach") | wird jetzt trainiert |

**Warum die Trennung trägt:** Ein Sprachmodell kann echte Signale nicht
darstellen, deshalb wäre jedes Deutungstraining eine Übung an Fiktion. Eine
Frage zu formulieren, die Klarheit schafft, ist dagegen reine Sprache, und die
kann simuliert werden.

**Wie es umgesetzt ist:** Die Figur `per_ds_gemischte_signale` bleibt
mehrdeutig, solange der Nutzer rät, und antwortet klar, sobald er fragt. Das
Bewertungskriterium `ec_uncertainty_resolution` bewertet ausdrücklich nicht,
ob die Antwort Ja oder Nein war, sondern ob die Unsicherheit sprachlich
aufgelöst wurde statt gedeutet.

**Unverändert:** Die Kalibrierung der eigenen Einschätzung gegen die Realität
läuft weiterhin ausschließlich über die Reflexionsschleife.

**Wenn der Nutzer das anders sieht,** wird `sc_ds_unklarheit_aufloesen`
entfernt und W1 wieder auf `trained_by: [reflection]` gesetzt. Das ist eine
Änderung von zehn Minuten.

---

### E28: Eine Datei je Trainingswelt. **entschieden**
`knowledge/scenarios-networking-business.yaml` und
`knowledge/scenarios-dating-social.yaml`. Loader und Prüfer lesen alle Dateien,
die mit `scenarios` beginnen.

**Warum nicht eine Datei:** Die Welten haben unterschiedliche Gestaltungsregeln
und werden getrennt bearbeitet. In einer Datei wären sie nach der dritten Welt
nicht mehr zu überblicken. Der Prüfer stellt sicher, dass IDs über alle Welten
hinweg eindeutig bleiben.

**Folge in der App:** Die Trainingsseite hat eine Weltauswahl, und der
Vorschlag wird innerhalb der gewählten Welt berechnet. Eine Empfehlung, die
zwischen Messegespräch und Bar springt, wäre nicht hilfreich. Die
Veranstaltungsvorbereitung ist auf die Business-Welt begrenzt.

---

### E29: Der Tagesablauf ist eine Liste mit Zustand, kein Assistent. **entschieden**
Das Dashboard zeigt die vier Schritte des 15-Minuten-Trainings, hakt ab, was
heute schon passiert ist, und verlinkt auf den ersten offenen Schritt.

**Warum keine Führung durch einen Ablauf:** Ein Assistent, der Schritt für
Schritt weiterschaltet, erzwingt eine Reihenfolge, die nicht immer passt. Wer
zehn Minuten Zeit hat, will vielleicht nur das Gespräch. Eine Liste mit Zustand
zeigt dasselbe, lässt aber springen.

**Kein zusätzlicher Zustand:** Was heute passiert ist, steht ohnehin in den
Tabellen. Der Plan wird daraus abgeleitet, nichts wird doppelt gespeichert.

**Aufwärmübungen:** 10 Stück in `knowledge/warmups.yaml`, jede unter zwei
Minuten, ohne Partner, mit Prinzip-Referenz. Die Auswahl ist deterministisch
nach Datum: an einem Tag steht dieselbe Übung, über die Woche wird gewechselt.
Grundlage ist P17, Improvisationsübungen senken Unsicherheitsintoleranz.

Alle Übungen sind ausdrücklich laut zu sprechen, nicht zu tippen. Sonst
trainieren sie dasselbe Falsche wie eine reine Textsimulation.

---

### E30: Voice über den Browser, nicht über einen Dienst. **entschieden, mit Datenschutzvorbehalt**
Die Spracheingabe nutzt die Web Speech API des Browsers. Kein zusätzlicher
Dienst, kein API-Key, keine neue Abhängigkeit, keine Kosten.

**Warum überhaupt jetzt:** Risiko R1 aus `docs/09-mvp.md` ist das größte des
Projekts: Tippen erlaubt unbegrenztes Nachdenken, Löschen und Umformulieren,
ein echtes Gespräch nicht. Solange nur getippt wird, trainiert die App
möglicherweise Aufsätze.

**Datenschutzvorbehalt, ausdrücklich:** Chrome schickt die Aufnahme zur
Erkennung an einen Dienst des Browserherstellers. Für eine App mit
persönlichen Gesprächen ist das eine bewusste Entscheidung, keine Kleinigkeit.
Die Funktion ist deshalb standardmäßig aus, und der Hinweis steht direkt neben
dem Schalter, nicht in einer Fußnote.

**Was ausgewertet wird:** Sprechtempo und Füllwörter, gerechnet aus dem
erkannten Text und der gemessenen Dauer. Kein Audio wird gespeichert. Für
gutes Sprechtempo gibt es keinen belegten Richtwert, deshalb nennt die App
keinen: sie zeigt die Zahl und sagt dazu, dass sie keinen Zielwert hat.

**Wo Spracherkennung fehlt** (Firefox; zu Safari siehe E86), bleibt die Texteingabe, ohne
Fehlermeldung und ohne Hinweis auf etwas Fehlendes.

---

### E31: Die Anschlussfragenquote wird als Untergrenze ausgewiesen. **entschieden**
Beim Bau der Spracheingabe fiel ein Fall auf, der die Grenze der Methode zeigt:
Die Figur sagt "läuft, ehrlich gesagt zu gut", der Nutzer fragt "was heißt denn
zu gut". Das ist eine mustergültige Anschlussfrage, wird aber nicht gezählt,
weil "gut" als Füllwort gilt.

**Konsequenz:** Die Zahl wird nicht mehr als Quote präsentiert, sondern als
das, was sie ist. Im Feedback und im Prompt an das Bewertungsmodell steht
ausdrücklich: gezählt wird, wer ein Wort aus der vorherigen Antwort aufgreift,
ein hoher Wert ist ein Beleg, ein niedriger allein noch kein Fehler.

**Zusätzlich:** Wörter, die in Gesprächen über einen Betrieb meistens Inhalt
sind ("viel", "oft", "wenig", "schnell", "immer", "nie"), stehen nicht mehr auf
der Stoppwortliste. "gut", "klar" und "toll" bleiben drauf, dort überwiegt die
Füllwortverwendung.

---

### E32: Installierbare Web-App für Android, keine native App. **entschieden**
Manifest, Icons inklusive maskierbarer Fassung, Service Worker und eine
Offline-Seite. Damit lässt sich die App über Chrome zum Startbildschirm
hinzufügen und läuft ohne Browserleiste.

**Warum nicht nativ:** Ein App Store bedeutet eine zweite Codebasis, ein
Entwicklerkonto, Freigabeprozesse und eine getrennte Auslieferung. Für einen
Nutzer steht das in keinem Verhältnis. Der Nutzer hat Android bestätigt, damit
entfallen auch die iOS-Eigenheiten.

**Was der Service Worker ausdrücklich nicht tut:** Seiten und API
zwischenspeichern. Der Inhalt ist persönlich und ändert sich laufend, ein alter
Stand wäre schlimmer als eine Fehlermeldung. Netz zuerst, Zwischenspeicher nur
für Symbole und die Offline-Seite.

---

### E33: Der Pooler wird im Code erkannt, nicht in der Anleitung erklärt. **entschieden**
*Überholt durch E78: es gibt keinen Pooler mehr.*

Supabase bietet drei Wege in dieselbe Datenbank. Der Transaktions-Pooler auf
Port 6543 verträgt keine Prepared Statements. Wer das nicht abschaltet, bekommt
sporadische Fehler, die erst unter Last auftreten.

**Umsetzung:** `src/lib/connection.ts` leitet die Verbindungsoptionen aus der
URL ab und schaltet Prepared Statements im Transaktions-Pooler automatisch ab.
Sieben Tests decken die Fälle ab.

**Warum nicht per Anleitung:** Eine Anleitung wird überlesen, und der Fehler
zeigt sich nicht sofort. Was der Code selbst erkennen kann, gehört in den Code.

**Was nicht abgefangen werden kann:** `npm run seed` legt Tabellen an, das geht
über den Transaktions-Pooler nicht zuverlässig. Dafür braucht es den
Session-Pooler oder die direkte Verbindung. Steht in `HANDOVER.md`.

---

### E34: Zwei Deployment-Wege, kein bevorzugter. **entschieden**
*Überholt durch E78: ein Weg, Cloudflare.*

`vercel.json` für Vercel (Region Frankfurt, Laufzeiten für Gesprächszug und
Bewertung) und ein `Dockerfile` für beliebige Container-Hoster. `next.config.ts`
baut dafür einen eigenständigen Server.

**Warum beides:** Der Entwickler, der das deployt, hat womöglich eine
Hausmeinung. Ein Projekt, das nur auf einem Hoster läuft, erzwingt eine
Diskussion, die nichts mit dem Produkt zu tun hat. Der eigenständige Server ist
getestet und startet ohne weitere Abhängigkeiten.

---

### E35: Selbstauskunft statt Logsuche. **entschieden**
`/api/health` liefert in einem Aufruf: Datenbankverbindung mit Antwortzeit und
erkannter Verbindungsart, Stand der Wissensbasis, ob der API-Key da ist, ob der
Zugangsschutz aktiv ist. Dazu `npm run check` für dasselbe auf der Kommandozeile,
in Klartext.

**Warum:** Nach einem Deployment ist die Frage immer dieselbe: läuft es, und
wenn nicht, woran liegt es. Ein Stacktrace beantwortet das schlecht.

**Datenschutz:** Der Endpunkt liegt hinter dem Zugangscode. Zugangsdaten stehen
nicht drin, die Datenbank-URL ist auf Host und Port gekürzt.

---

### E36: Anbieterwechsel als Abstraktion, nicht als Austausch. **entschieden**
Der Wechsel von Anthropic auf Google Gemini ist umgesetzt, aber nicht als
Ersetzung. `src/engine/providers/` enthält eine Schnittstelle mit zwei Methoden
(`streamTurn`, `evaluate`) und zwei Umsetzungen. `AI_PROVIDER` entscheidet.
Simulation und Bewertung kennen keinen Anbieter mehr.

**Warum nicht einfach tauschen, wie vorgeschlagen:** Das größte bekannte Risiko
dieses Projekts ist, dass die simulierte Figur zu nett bleibt und ihr verdeckter
Zustand nicht fällt (Risiko R2 in `docs/09-mvp.md`). Welches Modell das besser
aushält, weiß vorher niemand, und es lässt sich nur am echten Gespräch
entscheiden. Mit der Abstraktion ist dieser Vergleich ein Variablenwechsel. Ohne
sie wäre jeder Vergleich ein zweiter Umbau.

**Kosten der Entscheidung:** Beide SDKs bleiben als Abhängigkeit im Projekt,
etwa 400 Zeilen Code mehr, und eine Schnittstelle, die bei jeder neuen
Anbieterfunktion nachgezogen werden muss. Die Schnittstelle ist deshalb bewusst
dünn gehalten: was sich nicht bei beiden sauber abbilden lässt, gehört nicht
hinein.

**Verworfene Alternative:** `@anthropic-ai/sdk` entfernen und `client.ts`
umschreiben, wie im Nachtrag des Entwicklers vorgeschlagen. Schneller, aber
einwegig.

---

### E37: Gemini nur auf der kostenpflichtigen Stufe. **entschieden**
*Geändert am 25.12.2026: Der Nutzer entscheidet selbst zwischen Free und Paid Tier. Für echte Inhalte bleibt Paid Tier die Empfehlung, die Begründung unten gilt unverändert.*
*Bestätigt am 28.12.2026: Für Rückfragen gilt Free Tier (E90, E91).*

Das Google-Cloud-Projekt hinter dem Key muss auf Paid Tier stehen.

**Warum:** Auf der kostenlosen Stufe dürfen eingereichte Inhalte zur
Produktverbesserung verwendet werden, einschließlich menschlicher Prüfung. Diese
App speichert Dating-Reflexionen und Geschäftskontakte. Das ist eine
Datenschutzentscheidung, keine Kostenentscheidung.

**Unsicherheit, die bleibt:** Es gibt Hinweise, dass für Kunden im EWR die
Bedingungen der kostenpflichtigen Stufe ohnehin gelten. Darauf wird hier nichts
gebaut. Diese Feststellung ist nicht selbst geprüft, sie stammt aus dem Nachtrag
des Entwicklers.

---

### E38: Modellnamen werden zur Laufzeit nachgeschlagen. **entschieden**
`verifyModels()` fragt beim Anbieter die Modellliste ab und vergleicht sie mit
den eingestellten Namen. `npm run check`, `npm run smoke` und `/api/health`
melden, wenn ein Name nicht existiert.

**Warum:** Der Nachtrag des Entwicklers schlug `gemini-2.5-flash` und
`gemini-2.5-pro` vor. Beide werden laut Google frühestens am 16. Oktober 2026
abgeschaltet, also gut vier Wochen nach dieser Übergabe. Ein hartkodierter
Modellname, der vier Wochen hält, ist kein Einzelfall, sondern der Normalfall.
Die App muss das selbst merken können.

**Standard:** `gemini-3.8-flash` für Simulation und Bewertung, allgemein
verfügbar seit dem 2. September 2026.

**Abweichung vom Vorschlag, geteilte Modelle:** Der Nachtrag schlug Flash für
die Simulation und Pro für die Bewertung vor. Das ist der richtige Gedanke, nur
gibt es in der 3er-Reihe derzeit kein allgemein verfügbares Pro-Modell,
`gemini-3.1-pro-preview` ist Vorschau. Deshalb vorerst dasselbe Modell für
beides, über `MODEL_SIMULATION` und `MODEL_EVALUATION` getrennt einstellbar,
sobald sich das ändert. Die Angaben zu Modellständen sind im September 2026
recherchiert und veralten schnell; `npm run check` ist die verlässlichere
Auskunft als dieser Absatz.

---

### E39: Belege werden serverseitig geprüft, nicht nur gefordert. **entschieden**
`evaluateSession` prüft jedes `quote` gegen das Transkript. Fehlt ein Beleg,
geht genau eine Nachfrage raus, die die betroffenen Fälle benennt. Was danach
immer noch nicht wörtlich im Transkript steht, wird verworfen.

**Warum:** Die Belegpflicht ist Regel 1 in `CLAUDE.md` und auf Schemaebene
erzwungen. Erzwungen war bisher aber nur, dass das Feld gefüllt ist, nicht dass
der Inhalt stimmt. Ein Modell, das einen plausiblen Satz erfindet, hätte die
Prüfung bestanden. Der Hinweis stammt aus dem Nachtrag des Entwicklers und war
berechtigt.

**Toleranz:** Leerraum, Zeilenumbrüche und typografische Anführungszeichen
werden vereinheitlicht, bevor verglichen wird. Inhaltliche Abweichungen
überleben das nicht, und das ist Absicht.

**Kosten:** Im schlechten Fall ein zweiter Bewertungsaufruf pro Sitzung. Das ist
ein Aufruf am Ende, kein Aufruf pro Zug.

---

### E40: Die Bewertung wird angenommen, nicht abgewartet. **entschieden**
*Laufzeit und Host geändert durch E80, das Prinzip gilt weiter.*

`POST /api/sessions/<id>/evaluate` legt einen Auftrag an und antwortet sofort.
Die Arbeit laeuft danach in `after()` von Next. Die Feedbackseite fragt den
Stand ueber `GET` ab. Tabelle `evaluation_jobs`.

**Warum:** Vorher hielt der Browser die Anfrage offen, bis das Modell fertig
war. Zwei Probleme. Auf dem Handy sieht eine Seite, die zwei Minuten nichts
tut, kaputt aus. Und `vercel.json` musste 300 Sekunden Funktionslaufzeit
fordern, die es nur in groesseren Tarifen gibt. Beide Laufzeiten stehen jetzt
auf 60 Sekunden.

**Was ein Auftrag kann, was eine Anfrage nicht kann:** Die Seite darf
geschlossen werden, das Ergebnis steht beim naechsten Aufruf da. Ein
abgebrochener Lauf ist erkennbar und wiederholbar, statt stumm zu verschwinden.

**Bewusst nicht gebaut:** Keine Warteschlange, kein zusaetzlicher Dienst. Ein
Nutzer, ein Auftrag zur Zeit, eine Tabelle.

**Grenze, offen benannt:** `after()` laeuft weiter in derselben
Funktionsausfuehrung. Reisst der Host sie nach 60 Sekunden ab, bricht auch die
Bewertung ab. Das faellt jetzt aber auf: nach zehn Minuten gilt ein Auftrag als
abgebrochen und die Seite bietet einen neuen Versuch an, statt ewig zu drehen.
Wenn sich im Betrieb zeigt, dass 60 Sekunden nicht reichen, ist der naechste
Schritt ein hoeherer Wert in `vercel.json`, nicht ein Umbau.

---

### E41: Eigentuemerschaft wird geprueft, auch bei einem Nutzer. **entschieden**
`src/lib/access-control.ts` ist die eine Stelle, an der "wem gehoert das"
beantwortet wird. Jeder Schreibzugriff auf einen Nutzerdatensatz geht dort
vorbei. Export und Loeschen arbeiten ebenfalls auf den eigenen Zeilen statt auf
der ganzen Tabelle.

**Warum jetzt und nicht spaeter:** Der Zugangscode ist ein Riegel, keine
Anmeldung. Eine geratene Session-ID durfte bisher reichen, um fremde Daten zu
aendern. Bei einem Nutzer ist das folgenlos, aber die Pruefung jetzt einzubauen
kostet ein paar Zeilen, sie spaeter nachzuruesten heisst, jede Abfrage der App
noch einmal anzufassen.

**Bewusst nicht gebaut:** Rollen, Rechte, Mandanten. Eine Konstante, drei
Funktionen.

---

### E42: Ein Anbieter, der kein Modell aufruft. **entschieden**
`AI_PROVIDER=fake` liefert feste Antworten und einen festen Zustandsverfall.
Damit laeuft `npm run e2e:gespraech` den ganzen Weg durch: Gespraechszug,
Stromfilter, verdeckter Zustand, Ausstieg der Figur, Auftrag, Bewertung,
Belegpruefung.

**Warum:** Genau dieser Weg war der einzige, der nie vollstaendig gelaufen ist,
weil er einen API-Key brauchte. Dabei sitzt dort die meiste Verdrahtung. Ein
Fehler im Stromfilter haette bedeutet, dass der Nutzer die Innereien der
Simulation sieht, und das waere erst im ersten echten Gespraech aufgefallen.

**Was er ausdruecklich nicht ersetzt:** Die Frage, ob ein echtes Modell den
verdeckten Zustand ehrlich fallen laesst. Das bleibt `npm run smoke` und bleibt
das Go/No-Go.

**Sicherung gegen den offensichtlichen Missbrauch:** Er wird nie automatisch
gewaehlt, auch nicht als Rueckfall ohne Key. `/api/health` meldet ihn als
Fehler, `npm run check` ebenso, und die Startseite zeigt einen Warnhinweis. Ein
Betrieb, der unbemerkt Textbausteine liefert, waere schlimmer als einer, der
mit fehlendem Key ehrlich stehenbleibt.

---

### E43: Die Aufbewahrungsfrist laeuft nach Plan, nicht auf Knopfdruck. **entschieden**
*Der Zeitplan steht jetzt in `wrangler.jsonc`, ohne Endpunkt und ohne `CRON_SECRET` (E81).*

`/api/cron/prune` loescht Rohtranskripte aelter als `RETENTION_DAYS`, taeglich
um 4 Uhr ueber den Zeitplan in `vercel.json`. Der Knopf unter `/daten` bleibt
zusaetzlich.

**Warum:** Eine Frist, die jemand von Hand durchsetzen muss, ist keine Frist,
sondern eine Absicht. Und Rohtranskripte sind der sensibelste Teil der Daten
bei gleichzeitig kuerzester Halbwertszeit.

**Schutz:** Der Endpunkt prueft `Authorization: Bearer <CRON_SECRET>` in
konstanter Zeit. Ohne gesetztes Geheimnis antwortet er mit 503, statt offen zu
stehen. Er ist von der Zugangscode-Sperre ausgenommen, weil der Zeitplan des
Hosts kein Cookie hat.

**Was bleibt:** Bewertungen, Kalibrierung und Fortschritt. Was das Training
ausmacht, sind die Befunde, nicht der Wortlaut von vor drei Monaten.

**Unsicherer Punkt:** Ein unsinniger Wert in `RETENTION_DAYS` faellt auf 90
zurueck, statt alles zu loeschen. Eine Null in einer Umgebungsvariable darf
nicht die gesamte Historie kosten.

---

### E44: Sprachausgabe lokal, Spracheingabe nicht. **entschieden**
Die Figur laesst sich vorlesen, ueber `speechSynthesis` des Browsers.
Abschaltbar, standardmaessig aus.

**Warum es mehr ist als Bequemlichkeit:** Ein Gespraech zu lesen und eines zu
hoeren sind verschiedene Aufgaben. Wer mitliest, kann eine Antwort dreimal
durchgehen. Wer zuhoert, muss beim ersten Mal verstehen. Genau das ist die
Faehigkeit, die trainiert werden soll.

**Datenschutzunterschied zur Eingabe, ausdruecklich:** Beim Vorlesen verlaesst
nichts das Geraet, es werden die Systemstimmen verwendet. Bei der
Spracherkennung schickt Chrome die Aufnahme an einen Dienst des
Browserherstellers. Deshalb steht an beiden Schaltern ein anderer Hinweis.

---

### E45: Ein Gespraech hat eine Hoechstlaenge. **entschieden**
Zwanzig eigene Beitraege. Danach endet das Gespraech mit `endedBy: "limit"`.
Ab drei verbleibenden Beitraegen weist die App darauf hin. Ein beendetes
Gespraech nimmt keinen Beitrag mehr an, Antwort 409.

**Fachlich, und das ist der wichtigere Grund:** Ein Gespraech am Messestand
oder in der Kaffeeschlange dauert fuenf bis fuenfzehn Wortwechsel. Danach hat
man sich verabschiedet oder man sitzt zusammen und fuehrt ein anderes
Gespraech. Ein Training, das vierzig Zuege zulaesst, trainiert etwas, das so
nicht vorkommt. Wer nach zwanzig Zuegen nicht zum Punkt gekommen ist, hat ein
Ergebnis, und das Ergebnis heisst: zu lang gebraucht.

**Kosten:** Bei jedem Zug geht der gesamte Verlauf mit. Die Kosten wachsen
ueberproportional zur Zahl der Zuege. Ohne Grenze ist ein vergessener Tab ein
Kostenrisiko.

**Warum nicht mehr als zwanzig:** Weil die Zahl sonst keine Grenze waere,
sondern eine Beruhigung. Sie ist verstellbar in
`src/lib/conversation-limits.ts`.

---

### E46: Verbrauch wird gemessen, nicht geschaetzt. **entschieden**
Jeder Modellaufruf schreibt die gemeldeten Tokens mit, in `session_turns` und
`evaluation_jobs`. `/daten` zeigt die Summe.

**Warum:** Der Entwickler hat das im Nachtrag ausdruecklich verlangt, und er
hat recht: dieser Nutzer zahlt pro Aufruf, und bei jedem Zug geht der ganze
Verlauf mit. Was eine Sitzung kostet, laesst sich nur messen.

**Bewusst ohne Eurobetrag.** Preise aendern sich haeufiger als dieser Code.
Eine veraltete Eurozahl in der App waere schlechter als keine, weil sie
geglaubt wuerde. Gezeigt werden Tokens, umgerechnet wird beim Anbieter. Ein
Browsertest prueft, dass kein Eurobetrag hineinrutscht.

**Unterschieden wird:** "der Anbieter hat nichts gemeldet" und "null Tokens".
Wer beides vermischt, zeigt eine zu niedrige Summe als Tatsache. Beide Faelle
werden getrennt gezaehlt und getrennt formuliert.

---

### E47: Der Rauchtest faellt selbst ein Urteil. **entschieden**
`npm run smoke` spielt zwei Gespraeche gegen dieselbe Figur, eines gut und
eines schlecht, und sagt am Ende BESTANDEN oder NICHT BESTANDEN. Exitcode 1 bei
Nichtbestehen. Die Pruefungen und Schwellenwerte stehen in
`src/lib/smoke-verdict.ts`.

**Warum zwei Gespraeche:** Ein Modell, dessen Zustand immer faellt, ist genauso
unbrauchbar wie eines, dessen Zustand nie faellt. Beide reagieren nicht auf den
Nutzer. Der Unterschied zwischen gut und schlecht gespielt ist die eigentliche
Messung, nicht der Absolutwert. Ein Rauchtest mit nur einem Gespraech kann das
nicht sehen.

**Warum ein Urteil und nicht Zahlen:** Der Test laeuft genau einmal, beim
Entwickler, unter Zeitdruck. Zahlen auszugeben setzt voraus, dass der Leser
weiss, welche Zahlen gut sind. Diese Frage ist aber die Produktentscheidung,
und sie gehoert nicht in eine spontane Deutung.

**Woher die Schwellenwerte kommen:** aus dem Produktziel, nicht aus einer
Untersuchung. Drei Punkte Abfall bei schlechtem Spiel, zwei Punkte Unterschied
zwischen gut und schlecht. Das ist eine gesetzte Entscheidung und als solche
verhandelbar. Nicht verhandelbar ist, dass es Schwellen gibt: ohne sie gibt es
kein Urteil.

**Nicht blockierend, aber gemeldet:** ob die Figur aussteigt und ob sie Deutsch
mit echten Umlauten spricht. Beides ist reparierbar, ohne dass das Produkt in
Frage steht.

**Probelauf ohne Kosten:** `SMOKE_ALLOW_FAKE=1 npm run smoke` zeigt die Ausgabe
mit dem Fake-Anbieter. Das Urteil muss dann NICHT BESTANDEN lauten, weil der
Fake-Anbieter nicht auf den Inhalt reagiert. Genau das belegt, dass die Messung
misst.

---

### E48: Eine Startklar-Pruefung vor dem Livegang. **entschieden**
`npm run preflight` prueft in einem Lauf: Verbindung und Antwortzeit,
Verbindungsart, jede einzelne Tabelle, Modellnamen beim Anbieter, Zugangscode
und seine Laenge, Aufbewahrungsgeheimnis, Betriebsart. Zu jedem Fehler steht,
was zu tun ist.

**Warum zusaetzlich zu `npm run check`:** `check` beantwortet "ist alles
gesetzt". `preflight` beantwortet "geht das live". Zwei verschiedene Fragen.
Der haeufigste Deployment-Fehler ist eine halb gelaufene Migration, und die
sieht aus wie eine leere Wissensbasis. Deshalb wird jede Tabelle einzeln
geprueft und beim Namen genannt.

**Was sie ausdruecklich nicht ist:** ein Ersatz fuer den Rauchtest. Sie kostet
nichts und faengt ab, was vorher feststeht. Die Frage, ob das Produkt
funktioniert, beantwortet sie nicht und sagt das am Ende auch.

---

### E49: Zeitgesteuerte Laeufe werden in der Middleware geprueft. **entschieden**
*Überholt durch E81: es gibt keinen Endpunkt mehr.*

`/api/cron/*` ist vom Zugangscode ausgenommen, weil der Zeitplan des Hosts kein
Cookie hat. Die Ausnahme prueft aber selbst das `CRON_SECRET`, statt nur
durchzulassen. Die Route prueft danach noch einmal.

**Warum doppelt:** Eine blosse Ausnahme in der Middleware waere ein Fallstrick
fuer jede kuenftige Route unter diesem Pfad. Wer eine hinzufuegt und die
Pruefung vergisst, haette sie offen im Netz. Jetzt ist der Standard geschlossen.

**Vergleich ueber Hash:** Beide Seiten werden vor dem Vergleich gehasht. Ein
direkter Vergleich in konstanter Zeit steigt bei unterschiedlicher Laenge
sofort aus und verraet damit die Laenge des Geheimnisses. Bei zwei Hashes ist
das egal, sie sind immer gleich lang.

---

### E50: Das Radar sagt, was heute zu üben ist und was gewachsen ist. **entschieden**
Auf der Startseite stehen zwei Antworten: die eine Übung für heute mit dem Knopf
"Heute üben" und die Fähigkeit, die zuletzt am stärksten gewachsen ist. Alles
wird aus der lokalen Datenbank gerechnet, ohne Modellaufruf.

**Die Übung:** Ein angefangenes Replay aus den letzten drei Gesprächen geht vor.
Sonst gilt dieselbe Regel wie auf der Trainingsseite, in der Welt des letzten
Gesprächs.

**Wachstum:** Erst ab drei bewerteten Gesprächen zur selben Fähigkeit, und nur
wenn das letzte mindestens einen Punkt über dem Schnitt davor liegt. Sonst steht
dort, dass es keine Aussage gibt. Beide Schwellen sind Setzungen, nicht belegt.
Im sichtbaren Text steht keine Zahl, die Datenbasis ist aufklappbar (E14).

---

### E51: Der Tag ist ein deutscher Tag, und ohne Netz gibt es trotzdem eine Übung. **entschieden**
Der Server läuft in der Cloud meist auf UTC. Der Tagesplan sprang dadurch erst
nachts um eins oder zwei auf den neuen Tag um, und Uhrzeiten waren verschoben.
Alle Datumsangaben rechnen jetzt fest mit `Europe/Berlin` (`src/lib/zeit.ts`).

**Installation:** Manifest, Symbole, Service Worker und Offline-Seite sind ohne
Zugangscode abrufbar. Der Browser holt sie ohne Cookie, und mit der Sperre davor
ließ sich die App nicht installieren. Sie enthalten nichts Persönliches.

**Offline:** Die Offline-Seite zeigt die Aufwärmübungen aus der Wissensbasis.
Gespräche brauchen weiterhin Netz (E32 bleibt).

---

### E52: Ein Beitrag hat höchstens 2000 Zeichen. **entschieden**
E45 begrenzt die Zahl der Beiträge, aber nicht ihre Länge. Ein versehentlich
eingefügter langer Text wäre bei jedem weiteren Zug erneut mitgeschickt worden.
Die Zahl ist eine Setzung, nicht belegt. Im echten Gespräch wäre ein Beitrag
dieser Länge ein Vortrag.

**Fehlgeschlagener Zug:** Kommt keine Antwort, wird auch der eigene Beitrag
nicht gespeichert. Der Text steht wieder im Feld.

---

### E53: Wer schon an der Schwelle startet, geht erst, wenn der Wert weiter fällt. **entschieden**
Vier von 17 Figuren starten auf oder unter ihrer Ausstiegsschwelle, etwa die
höflich Desinteressierte. Das Gespräch endete damit nach dem ersten Beitrag,
solange der Wert nicht sofort stieg. Ab zwei Beiträgen wird bewertet, also gab
es dann auch kein Feedback.

**Regel:** Die Grenze gilt je Wert. Sie ist die Schwelle der Figur oder ein
Punkt unter ihrem Startwert, je nachdem, was niedriger ist. Code und Prompt
nutzen dieselbe Funktion (`exitLimits`). Seit E88 sind es zwei Punkte. Der Ausstieg bleibt möglich: bei null
geht jede Figur, und sie darf sich weiterhin selbst verabschieden.

Die Werte der Figuren sind unverändert. Ob ein echtes Modell die Grenze gut
trifft, zeigt erst `npm run smoke`.

---

### E54: Formulare verlieren nichts, und ohne Vorhersage gibt es keinen Vergleich. **entschieden**
Reflexionen und Missionen entstehen unterwegs, oft mit schlechtem Netz. Ein
Fehler beim Speichern hat bisher das ganze Formular durch eine Fehlerseite
ersetzt. Jetzt bleibt der Text stehen, geleert wird erst nach dem Speichern, und
ein Doppelklick speichert nur einmal (`app/save-form.tsx`).

**Keine erfundene Angabe:** "Befürchtung eingetreten?" war mit "nein"
vorbelegt, auch wenn nie eine Befürchtung genannt wurde. Das hat die
Kalibrierung geschönt. Gefragt wird jetzt nur noch nach einer genannten
Befürchtung, und eine Antwort ist Pflicht. Alte Einträge ohne Befürchtung zählen
nicht mehr mit.

**Namen:** Die Prüfung auf Namen mit Anrede gilt jetzt in allen Textfeldern über
Personen, nicht nur im Rollenfeld. Ein Name ohne Anrede fällt weiterhin nicht
auf. Deshalb lässt sich eine einzelne Notiz jetzt löschen.

**Nach der Aufbewahrungsfrist:** Ist der Wortlaut gelöscht, bietet das Feedback
kein Replay mehr an. Es hätte nur die Bewertung gelöscht.

---

### E55: Angefangene Texte überstehen Wegtippen und Neuladen. **entschieden**
Wer ohne Netz auf einen anderen Menüpunkt tippte, landete auf der Offline-Seite,
und das halb ausgefüllte Formular war weg. Angefangene Texte merkt sich jetzt der
Browser-Tab (`src/lib/entwurf.ts`), im Formular und im Gespräch. Sie gehen nicht
an den Server und sind mit dem Tab weg.

**Im Gespräch gilt weiter: nichts zurücknehmen.** Bisher ließ sich ein Satz durch
Neuladen löschen. Das geht jetzt nicht mehr.

**Offline-Seite:** Sie fragt alle vier Sekunden nach, ob der Server antwortet,
und kehrt dann von selbst zurück. Vorher versuchte sie es nur einmal.

---

### E56: Next.js 16 statt 15. **entschieden**
React meldete selten den Fehler 418 beim Laden. Ursache ist ein Fehler in React
19.2: Kommt ein Teil der Seite nach, während React sie übernimmt, fängt React bei
einem Element neu an und sucht es an der falschen Stelle. React 19.3 behebt das.
Next bringt sein React selbst mit, und die 15er-Reihe hat die Korrektur in
15.5.31 nicht. Next 16.5.3 hat sie.

**Gemessen** mit absichtlich verzögerter Auslieferung: vorher 57 Fehler bei 1.844
Aufrufen, nachher keiner bei 1.900.

**Folge:** Der Zugangsschutz liegt jetzt in `proxy.ts`, so heißt `middleware.ts`
in Next 16.

---

### E57: Erst die Antwort, dann der nächste Satz, und die App stellt die Uhr. **entschieden**
Wer neu lud, während die Figur noch antwortete, durfte weiterschreiben. Dann
standen zwei Beiträge auf demselben Platz, und die Antwort landete hinter dem
falschen Satz. Jetzt wartet die Seite und holt die Antwort selbst nach. Der
Server nimmt so lange weder Beitrag noch Auswertung an, höchstens 60 Sekunden.
Danach gilt die Antwort als verloren, sonst hinge das Gespräch fest.

**Uhrzeit:** Zeitpunkte setzt jetzt die App, nicht die Datenbank. Eine Datenbank
auf deutscher Zeit hat vorher alles um ein bis zwei Stunden verschoben, auch den
Tageswechsel im Tagesplan.

---

### E58: Verbreitete Vornamen werden erkannt. **entschieden**
Regel 5 verlangt, dass das Formular Namen verhindert. "Mit Sabine geredet" ging
bisher durch. Jetzt prüft `src/lib/rolle.ts` eine Liste verbreiteter Vornamen und
nennt in der Meldung das gefundene Wort.

**Annahme, nicht belegt:** Die Liste ist von Hand zusammengestellt. Namen, die
auch etwas anderes heißen (Ernst, Mark, Max), fehlen mit Absicht.

**Lücke bleibt:** Nachnamen allein und seltene Vornamen fallen nicht auf.

---

### E59: Änderungen an einem Gespräch laufen nacheinander. **entschieden**
*Der Grundsatz gilt weiter, umgesetzt ist er jetzt nach E79.*

Schickten Handy und Rechner im selben Augenblick, wurde beides gespeichert und
beides bezahlt. Genauso ließ sich eine Auswertung doppelt starten. Und wer alle
Daten löschte, während noch eine Antwort lief, fand deren Text danach wieder in
der Datenbank.

Jetzt sperrt jede Änderung zuerst die Zeile des Gesprächs
(`src/lib/session-lock.ts`). Wer zu spät kommt, bekommt nichts gespeichert, und
sein Satz steht nach dem Neuladen wieder im Feld. Ist das Gespräch inzwischen
gelöscht, werden Antwort und Bewertung verworfen.

**Warum kein eindeutiger Index:** Er bräuchte eine Migration, die an schon
vorhandenen doppelten Einträgen scheitern würde, und löst das Löschen nicht.

**Regel dabei:** Innerhalb der Sperre nur `tx` verwenden und nie ein Modell
aufrufen. Am Transaktions-Pooler gibt es nur eine Verbindung.

---

### E60: Nach der Frist geht ein Gespräch ganz, nie halb. **entschieden**
Die Frist aus E43 galt je Beitrag. Ein nach Wochen fortgesetztes Gespräch verlor
so nur seine erste Hälfte, und neue Beiträge landeten vor den alten. Jetzt zählt
der älteste Beitrag, und der ganze Wortlaut geht. Das offene Gespräch wird dabei
geschlossen. Bewertungen bleiben.

**Preis:** Auch neuere Beiträge in einem alten Gespräch gehen mit. Das löscht im
Zweifel mehr Persönliches, nicht weniger.

---

### E61: Auch Nachnamen, Schreibweisen und Kontaktdaten. **entschieden**
Ergänzt E58. Bisher gingen "Müller hat zugesagt", "mit sabine geredet" und
"Dr Muster" durch. Jetzt erkennt `src/lib/rolle.ts` zusätzlich verbreitete
Nachnamen, mehr Vornamen, Kleinschreibung und "Joerg" statt "Jörg", Namen nach
"namens" oder "er heißt", im Rollenfeld auch "J. Muster", dazu E-Mail-Adressen
und Telefonnummern.

**Bewusst nicht gesperrt:** Nachnamen, die auch ein Beruf oder ein Wort sind,
etwa Schneider, Zimmermann, Koch, Klein, Keller. In einer App über
Handwerksbetriebe wäre das Formular sonst unbrauchbar.

**Geprüft:** Kein falscher Treffer in den Texten aus `knowledge/` und `docs/`.
Das sagt nichts darüber, wie viele echte Namen durchgehen.

**Lücke bleibt:** Seltene Namen ohne Anrede und die bewussten Ausnahmen oben.
Die Firma eines Inhabers ("Tischlerei Schmidt") gilt als Name, denn sie
bezeichnet eine Person.

---

### E62: Bedienbar auf langsamen Geräten, mit Tastatur und großer Schrift. **entschieden**
**Ein Eintrag entsteht genau einmal.** Ging die Antwort beim Speichern verloren,
stand der Text noch im Formular, und das zweite Senden legte ihn doppelt an.
Jeder Eintrag trägt jetzt eine Kennung aus Vorgang und Inhalt (`entryId`). Wer
den Text vorher ändert, bekommt bewusst einen zweiten Eintrag: lieber einer zu
viel als ein verlorener Satz.

**Früh Getipptes zählt.** Auf einem langsamen Gerät ist die Seite sichtbar,
bevor sie bedienbar ist. Text und Klick aus dieser Zeit werden nachgeholt.

**Schrift in rem, nicht in px.** Sonst wirkt die Schriftgröße nicht, die jemand
im Browser einstellt.

**Fokus.** Verschwindet ein Formular nach dem Speichern oder Löschen, geht der
Fokus auf die Überschrift darüber statt an den Seitenanfang.

---

### E63: Störungen zeigen nichts Internes und lassen einen Ausweg. **entschieden**
**Datenbankfehler werden nie im Wortlaut gezeigt.** Die Meldung von Drizzle
enthält die ganze Abfrage samt Werten. Lehnte die Datenbank die Antwort der
Figur ab, stand damit der verdeckte Zustand im Chat (Regel 4 lebt davon, dass
der Nutzer ihn nicht kennt). Jetzt steht dort nur, dass nichts gespeichert wurde.

**„Noch einmal versuchen“ lädt neu.** Vorher zeichnete der Knopf nur dieselbe
Fehlerseite noch einmal.

**Steuerzeichen werden entfernt** (`src/lib/eingabe.ts`). Aus einer PDF
eingefügter Text kann ein unsichtbares Nullzeichen enthalten, das Postgres
ablehnt. Der Eintrag ließ sich dann nie speichern.

**Ohne https sagt die Anmeldung, warum sie nicht klappt.** Das Cookie bleibt
bewusst auf https beschränkt.

**Kontrast mindestens 4,5 zu 1,** hell und dunkel, auch für Platzhalter. Ein
Browsertest misst das.

---

### E64: Der Server prüft, was das Modell liefert, nicht nur den Beleg. **entschieden**
Regeln im Prompt sind Bitten. Bisher wurde nur das Zitat geprüft. Jetzt auch:

- **Skala.** Dem Modell wurde nie gesagt, worauf sich `score` bezieht, die App
  zeigt aber "von 10". Der Prompt nennt jetzt 1 bis 10. Ein Wert außerhalb wird
  verworfen, nicht umgerechnet: 85 kann 8,5 heißen oder ein Irrtum sein.
- **Keine Zahlenwerte im Text** (Regel 2). Prozent, Punkte und Zählungen lösen
  die eine Nachfrage aus, danach wird der Befund verworfen. Zahlen, die im
  Gespräch gefallen sind, bleiben erlaubt.
- **Ein Befund pro Fähigkeit.** Der erste zählt.
- **Ohne Beleg keine Nachfrage.** Der Prompt verlangte einen Befund auch ohne
  Beleg, der Server fragte dann nach und verwarf ihn doch. Das kostete einen
  zweiten Aufruf ohne Ergebnis.
- **Scheitert die Nachfrage,** gelten die belegten Befunde des ersten Aufrufs.
- **Zustandsblock.** Steckt er in einem Codeblock oder vor der Antwort, wird er
  trotzdem gelesen. Sonst bliebe der Zustand stehen (Regel 4).

**Grenze:** Geprüft mit nachgestellten Antworten. Wie oft ein echtes Modell so
antwortet, ist nicht bekannt.

---

### E65: Jeder Modellaufruf hat auch eine Zeitgrenze. **entschieden**
Nimmt der Anbieter die Verbindung an und schweigt, hing das Gespräch ohne
Meldung. Ein Zug endet jetzt nach 50 Sekunden, eine Bewertung nach 4 Minuten
(auf Vercel früher, siehe E66). Der Text steht danach wieder im Feld. Die Bewertung hat bei Gemini
zusätzlich eine Obergrenze von 16000 Tokens (Regel 10). Beide Zahlen sind
Setzungen, nicht an der echten API gemessen.

**Gleichzeitig fertige Bewertungen** schreiben den Fortschritt nacheinander.
Vorher standen Fähigkeiten doppelt da und Gespräche fehlten.

**Der Vorschlag kennt alle Gespräche.** Er sah nur die letzten zehn und nannte
ältere Übungen "noch nicht geübt".

**Formularfelder haben 2000 Zeichen,** wie ein Beitrag im Gespräch (E52). Zu
langer Text wird gemeldet, nicht still gekürzt.

---

### E66: Die Bewertung kennt die Laufzeit des Hosts. **entschieden**
*Überholt durch E80.*

Auf Vercel endet die Funktion nach 60 Sekunden (E40), die Zeitgrenze aus E65 lag
aber bei Minuten. Eine zu lange Bewertung wäre stumm gestorben, die Seite hätte
es erst nach zehn Minuten gemeldet. Jetzt gilt eine Frist für die ganze
Bewertung samt Nachfrage: 50 Sekunden auf Vercel, sonst 4 Minuten. Läuft sie
erst in der Nachfrage ab, gelten die belegten Befunde des ersten Aufrufs.

**Grenze:** Vercel wird an der Umgebungsvariable `VERCEL` erkannt. Das ist nicht
auf Vercel selbst geprüft. Fehlt sie dort, bleibt es beim Verhalten aus E40.
Reichen 50 Sekunden im Betrieb nicht, steigen `maxDuration` und diese Frist
zusammen.

---

### E67: Zurück und Vor laden den heutigen Stand. **entschieden**
Next zeigt beim Zurückgehen die gemerkte Seite. Ein laufendes Gespräch stand
dann ohne seine Beiträge da, und nach einem Replay erschien die schon ersetzte
Bewertung mit Knopf. `app/zurueck.tsx` lädt nach Zurück und Vor neu, außer ohne
Verbindung.

**Die Vorbereitung nennt drei Trainings und das passende zum Ort.** Deckten zwei
schon alle Schwerpunkte ab, blieb es dabei, und vor einer Messe fehlte das
Gespräch am Messestand.

**Feste Reihenfolge.** Bei gleicher Stufe entschied die Datenbank, was oben
steht. Nach jedem `npm run seed` konnten Vorschlag und Aufwärmübung wechseln.

**`npm run seed` läuft ganz oder gar nicht.** Bricht er ab, bleibt die alte
Wissensbasis stehen.

---

### E68: Der verdeckte Zustand bleibt verdeckt, auch bei falschem Format. **entschieden**
Die Figur liefert ihren Zustand in einem markierten Block mit. Schrieb das
Modell die Markierung groß, packte sie in einen Codeblock oder ließ sie weg,
stand der Block sichtbar im Gespräch. Zugleich blieb der Zustand stehen und
konnte nicht fallen (Regel 4). Jetzt wird der Block in all diesen Formen erkannt
und abgeschnitten. Ab dem ersten Zeichen, das einen Block einleiten könnte,
wartet der Textstrom, bis klar ist, was es war.

**Fragen ohne Fragezeichen.** "Woher", "Mit wem" und "Seit wann" zählen jetzt
als Frage. "Wie gesagt, ..." und "Was wir machen, ist ..." nicht mehr: folgt auf
das Fragewort ein Pronomen, ist es ein Nebensatz.

**Der Schnitt je Gespräch** unter Verbrauch zählt nur Gespräche mit gemessenem
Verbrauch, nicht die nur geöffneten.

---

### E69: Jede Aussage der Kalibrierung trägt ihre eigene Datenbasis. **entschieden**
Nicht jede Mission hat eine Befürchtung und eine Unannehmlichkeit. Bisher reichte
eine einzige Befürchtung unter acht Missionen für "in 100 Prozent der Fälle
eingetreten. Basis: 8 Missionen". Jetzt zählt jede Angabe für sich: unter drei
Fällen steht sie nicht da, sonst nennt sie ihre eigene Basis (Regel 3).

**Replay-Stelle.** Zeigt das Modell auf einen falschen Beitrag, gilt der, aus dem
das Zitat stammt. Vorher fiel der Replay-Knopf weg.

**Kontaktdaten.** Telefonnummern mit Klammern oder Punkt und Profile bei LinkedIn
und Xing werden wie E-Mail-Adressen abgelehnt (Regel 5).

---

### E70: Eine interessierte Reaktion ist kein Boomerasking. **entschieden**
"Das finde ich spannend. Wie sind Sie dazu gekommen?" enthält "ich" und
wiederholt kein Wort der Antwort. Das reichte bisher als Boomerasking und ging
als feststehende Tatsache an die Bewertung: gutes Zuhören wurde zum Fehler.
Wendungen, die sich auf das Gegenüber richten, zählen jetzt nicht mehr als
Erzählung über sich selbst. Reine Fragen auch nicht. Die Liste ist von Hand
gesammelt und nicht vollständig, deshalb bekommt das Modell den Hinweis, dass es
ein Wortvergleich ist.

**Vorschlag bei offener Mission.** Bisher kam immer das leichteste passende
Szenario außer dem letzten, also zwei im Wechsel. Jetzt kommt das, das am
längsten zurückliegt, noch nie gespielte zuerst, bei Gleichstand das leichteste.

**Sprechtempo** steht nicht mehr da, wenn die Zeit fast nur aus Pause besteht.

---

### E71: Figur und Bewertung wissen, was im Szenario gemeint ist. **entschieden**
**Figur.** Die Situationen sprechen den Nutzer an: "Du hast einen konkreten
Vorschlag gemacht." Genau so ging der Text an die Figur, die sich damit selbst
gemeint fühlen musste. Jetzt steht davor, dass "du" dort der Nutzer ist. Kommt in
der Situation etwas von der Figur vor, etwa "Schicken Sie mir mal was", bringt sie
es selbst ins Gespräch. Den Titel bekommt sie mit, weil der Satz oft nur dort steht.

**Bewertung.** Der Hinweis des Szenarios ("ein zweiter Versuch zählt als Fehler")
stand in der Wissensbasis und kam nie bei der Bewertung an, ebenso wenig, dass
ein Gespräch nicht zu gewinnen ist. Beides geht jetzt mit. In der Welt
dating_social steht ausdrücklich dabei, dass Interesse oder Zusage der Figur
nicht bewertet werden (Regel 8).

Geprüft ist, dass der Text beim Anbieter ankommt. Ob ein echtes Modell sich daran
hält, zeigt erst ein Lauf mit Key.

---

### E72: Jede Vorhersagefrage gehört zu einem Feld und fragt nach dem Scheitern. **entschieden**
Manche Vorlagen fragten "Wie wahrscheinlich sagt die Person zu, in Prozent?", das
einzige Prozentfeld hieß aber "Ablehnung". Wer mit 90 Prozent Zusage rechnete,
las auf der Startseite, er erwarte 90 Prozent Ablehnung. Andere Fragen ("Wie
viele der drei", "in Stunden") hatten gar kein Feld. Jetzt fragt jede
Prozentfrage nach dem Scheitern, und `validate.py` prüft, dass es zu jeder Frage
genau ein Feld gibt. Früher eingetragene Werte lassen sich nicht nachträglich
richtigstellen.

**Vergleich mit der Forschung.** Er steht erst ab drei Missionen da und zählt nur
Missionen, in denen jemand angesprochen wird. Ob ein Folgetermin zustande kommt,
misst die Studie nicht.

**Missionen löschen.** Wie Notiz und Veranstaltung, mit Rückfrage. Bei offenen
Missionen steht der Tag, an dem sie angelegt wurden, weil "morgen" sonst nach
zwei Tagen nichts mehr sagt.

---

### E73: Bewertet wird nur, wofür es ein Kriterium gibt. **entschieden**
Das Kompetenzmodell legt mit `mvp_scored` fest, welche Fähigkeiten bewertet
werden. Ausgewertet wurde dieses Feld nirgends. In acht Szenarien sollte das
Modell deshalb Ambiguitätstoleranz, Rahmen lesen oder Statusgefälle bewerten,
ohne Kriterium, und der geratene Wert ging in den Fortschritt ein. Jetzt bleiben
diese Fähigkeiten draußen. Geübt werden sie weiter.

Umgekehrt sollte "Fragen kalibrieren" bewertet werden und hatte kein Kriterium.
Es hat jetzt eines, belegt mit P3. `validate.py` prüft beides.

**Feedback.** Zu Fähigkeiten ohne Befund steht jetzt da, ob nichts Belegbares
gefunden wurde oder ob sie gar nicht bewertet werden. Vorher fehlten sie einfach,
und das ließ sich als Lob lesen.

**Hinweis der Figur.** In "Kaffeeschlange", "Raucherecke" und "Bar" kann eine
Figur kommen, die nicht zu gewinnen ist. Der Hinweis dazu stand in der
Wissensbasis und erreichte die Bewertung nicht, die Knappheit der Figur wäre dem
Nutzer angelastet worden. Er geht jetzt mit, wie der Hinweis des Szenarios (E71).

---

### E74: Eine Eröffnungsfrage kann keine Anschlussfrage sein. **entschieden**
Die erste Frage eines Gesprächs stand unter "Fragen ohne Bezug zum vorherigen
Beitrag" und ging so als feststehende Tatsache an die Bewertung. Vorher hatte aber
niemand etwas gesagt. Gezählt wird jetzt erst nach der Eröffnung, und die Seite
sagt das dazu. Alte Gespräche zeigen dadurch eine etwas andere Zahl.

**Vorbereitung auf eine Veranstaltung.** Die zwei Missionen waren fast immer die mit
der höchsten Stufe, auch wer dort niemanden kennt, bekam "Ein Nein annehmen".
Jetzt zählt, wie gut sie zu Veranstaltung und Teilnehmern passen, gewichtet wie
bei den Trainings. Die Stufe entscheidet nur noch bei Gleichstand.

**Verlauf.** Nach einer Antwort rollt die Seite an deren Anfang, nicht mehr an das
Ende des Verlaufs. Quer gehalten oder über der Tastatur war sie sonst schon oben
aus dem Bild. Die Schalter für Vorlesen und Sprechen stehen unter dem Antwortfeld,
damit Antwort, Feld und Senden zusammen sichtbar sind.

**Anrede.** Die Bewertung soll den Nutzer mit du ansprechen. Im Auftrag hieß er
bisher nur "der Nutzer". Ob ein echtes Modell das befolgt, zeigt erst ein Lauf mit Key.

---

### E75: Zuhören ist keine Antwortzeit. **entschieden**
Mit "Die Figur vorlesen lassen" lief die Uhr schon, während die Figur noch sprach.
Wer eine lange Antwort zu Ende hörte, sah die Zeit rot werden, und beim Sprechen
kam ein zu langsames Tempo heraus. Jetzt steht dort "Figur spricht …", und die Zeit
beginnt danach. Wer auf Sprechen oder Senden tippt, fällt der Figur ins Wort: das
Vorlesen endet. Vorher hätte das Mikrofon die Figur mitgeschrieben, und
zurücknehmen lässt sich das nicht. Auch beim Klick auf "Beenden" verstummt sie jetzt,
vorher redete sie auf der Feedbackseite weiter.

**Tippfehler und Diktat.** Löschen ist gesperrt, und die Spracherkennung liefert
keine Satzzeichen. Figur und Bewertung bekommen jetzt gesagt, dass beides kein
Befund ist. Ob ein echtes Modell sich daran hält, zeigt erst ein Lauf mit Key.

---

### E76: Vorlesen nur mit Stimmen auf dem Gerät. **entschieden**
Die App verspricht beim Vorlesen "nichts wird übertragen" (E44). Browser können aber
auch Onlinestimmen anbieten, und genommen wurde einfach die erste deutsche. Jetzt
zählen nur Stimmen, die der Browser als lokal meldet. Gibt es nur Onlinestimmen, sagt
die App das und liest nicht vor.

**Aufnahme.** "Aufnahme stoppen" bleibt sichtbar, bis der Browser das Ende meldet.
Vorher konnte man sofort neu starten: das Mikrofon lief dann, während der Knopf "aus"
zeigte. Stücke, die ein Browser mehrfach liefert, stehen nur noch einmal im Feld. Eine
echte Doppelung am Satzanfang ("ja, ja genau") kann dabei verschwinden.

**Formulare.** Wer beim Speichern weitertippt, behält den neuen Text (ergänzt E54).

**Löschen in zwei Fenstern.** Ist ein Eintrag schon weg, verschwindet er auch im zweiten
Fenster. Vorher stand dort dauerhaft "Prüfe die Verbindung".

**Höchstlänge.** Endet ein Gespräch an der Grenze aus E45, nennt das Feedback den Grund.
Vorher stand dort nichts.

---

### E77: Nach der Anmeldung zurück an dieselbe Stelle. **entschieden**
Läuft der Zugang mitten im Gespräch ab, fordert die App zum Neuladen auf. Danach
landete man auf der Startseite und musste das Gespräch suchen. Jetzt führt die
Anmeldung zurück auf die Seite, die offen war, angefangener Text steht wieder im
Feld. Erlaubt sind nur Seiten dieser App (`returnPath` in `src/lib/access.ts`),
sonst ließe sich der Link für fremde Ziele missbrauchen.

**Auswertung.** Lief der Zugang während der Auswertung ab, zählte "Wird ausgewertet"
endlos weiter. Jetzt lädt die Seite neu.

**Bewegung.** Wer im Gerät weniger Bewegung einstellt, bekommt im Gespräch kein weiches
Rollen mehr.

---

### E78: Alles auf Cloudflare, Workers und D1. **entschieden**
Vorgabe des Nutzers am 25.12.2026: 0 EUR für Hosting und Datenbank, kein Supabase,
kein externes Postgres. Die Next-App läuft über OpenNext auf Cloudflare Workers,
die Daten liegen in Cloudflare D1. Ein Anbieter, ein Befehl (`npm run deploy`), kein
Dienst, der nach Tagen ohne Zugriff pausiert.

**Verworfen: Speicher im Browser.** Auf den ersten Blick noch einfacher. Aber Handy
und Rechner sähen verschiedene Daten (E59), wer den Browser leert, verliert alles,
die automatische Löschfrist (E43) liefe nur bei offener App, und der verdeckte
Zustand der Figur läge offen beim Nutzer.

**Verworfen: Neubau ohne Next.** Hätte eine geprüfte App weggeworfen, um eine
Abhängigkeit zu sparen.

**Preis:** OpenNext steht zwischen Next und Cloudflare. Ein großer Sprung bei Next
kann warten müssen, bis OpenNext nachzieht. Bestehende Postgres-Daten werden nicht
übernommen.

**Grenze:** Geprüft in Cloudflares Laufzeit auf dem eigenen Rechner, nicht auf einem
echten Konto. Die Tarifgrenzen stammen nicht aus einer frischen Prüfung.

---

### E79: Die Bedingung steht in der Anweisung. **entschieden**
D1 kennt keine offenen Transaktionen, in denen man erst liest und dann entscheidet.
Die Sperre aus E59 geht so nicht mehr. Stattdessen schreibt jede Anweisung nur, wenn
ihre Bedingung im selben Moment noch gilt (`src/db/bedingt.ts`), und ein eindeutiger
Index verhindert zwei Beiträge auf demselben Platz. Schreibt sie nichts, wird neu
gelesen, und der Nutzer sieht den wirklichen Grund. Ein Browsertest mit zwei Geräten
prüft das.

**Fortschritt wird nicht mehr gespeichert,** sondern beim Lesen aus den Bewertungen
gerechnet. Eine Tabelle weniger, und er kann nicht mehr von den Bewertungen abweichen.

---

### E80: Die App rechnet in einem Durable Object. **entschieden**
Lokal gemessen braucht eine Seite rund 25 ms Rechenzeit. Der kostenlose Tarif erlaubt
einem gewöhnlichen Aufruf nach meinem Kenntnisstand 10 ms, einem Durable Object 30
Sekunden. Der Worker prüft deshalb nur den Zugang und reicht an ein einziges Objekt
weiter. Es speichert nichts, alle Daten liegen in D1.

**Verworfen: der bezahlte Tarif.** Er löst dasselbe Problem, ist aber nicht 0 EUR.

**Die Bewertung** läuft weiter, wenn die Seite geschlossen wird. Lokal geprüft mit
einer Bewertung von 35 Sekunden und abgebrochener Verbindung. Solange die Seite offen
ist, hält sie zusätzlich die Verbindung. Zeitgrenze für Bewertung samt Nachfrage:
2 Minuten. Nach 3 Minuten gilt ein Auftrag als abgebrochen und lässt sich neu starten.

**Grenze:** Dass die Rechenzeit im kostenlosen Tarif reicht, zeigt erst das erste
Deployment.

---

### E81: Ohne Zugangscode bleibt die App zu. **entschieden**
Bisher schaltete ein leerer Code den Schutz ab. Bei Cloudflare ist die Adresse sofort
für alle erreichbar, und zwischen Veröffentlichen und Code setzen liegt ein Moment.
Jetzt zeigt die App ohne Code nur eine Anleitung. Öffnen lässt sie sich ohne Code
allein mit `OHNE_ZUGANGSCODE=1`, gedacht für den eigenen Rechner.

Geprüft wird in `worker.ts`, bevor die App überhaupt startet. `npm run e2e:zugang`
prüft das am laufenden Worker.

**Der tägliche Löschlauf** ist kein Endpunkt mehr, sondern ein Zeitplan, den von außen
niemand aufrufen kann. `CRON_SECRET` entfällt.

---

### E82: Der Zugang hält auch dem Durchprobieren stand. **entschieden**
Bisher ließen sich am laufenden Worker beliebig viele Codes probieren, 200 in gut zwei
Sekunden. Jetzt gilt dreierlei:

**Mindestens 16 Zeichen.** Das stand schon in der Anleitung, geprüft hat es niemand.
Mit einem kürzeren Code bleibt die App geschlossen und sagt, warum. Das ist der
eigentliche Schutz.

**Eine Bremse:** zehn verschiedene Fehlversuche je Anschluss in 15 Minuten. Gezählt wird
auch, wer das Cookie ausrechnet, statt sich anzumelden: Es ist ein Hash des Codes, und
der Rechenweg steht offen im Repository. Vertippen am Rechner sperrt das angemeldete
Handy im selben Netz nicht. **Grenze:** Die Zählung liegt im Arbeitsspeicher. Cloudflare
kann mehrere Kopien betreiben oder eine neu starten, dann beginnt sie dort von vorn.

**Ohne Anmeldung nur lesen.** `/login` nahm vorher auch Server Actions und beliebig große
Anfragen entgegen. Ausgeführt hat die App solche Aktionen im Test nicht, aber das war ein
Verhalten von Next, keine eigene Regel.

Dazu Inhaltsregeln für den Browser (CSP): Die Seiten laden nichts von fremden Servern und
schicken nichts dorthin.

---

### E83: Störungen kosten weder Text noch Geld, und verraten nichts. **entschieden**
**Serverlog.** Lehnte die Datenbank einen Eintrag ab, stand der ganze Wortlaut im Log,
bei Cloudflare also außerhalb der Datenbank und außerhalb der Löschfrist. Drizzle
schreibt bei einer einzelnen Anweisung alle Werte in die Fehlermeldung, bei einem `batch`
nicht. Deshalb läuft alles, was Wortlaut speichert, als `batch`. Ein Browsertest liest
das Log mit.

**Bezahlte Ergebnisse** werden bei einem Aussetzer der Datenbank bis zu dreimal
gespeichert (`src/db/nochmal.ts`). Die Kennungen stehen vorher fest, ein zweiter Versuch
legt deshalb nichts doppelt an.

**Neustart der App.** Bei jedem Deployment startet Cloudflare das Durable Object neu.
Lesen wird dann wiederholt, Schreiben nicht: ob es schon gewirkt hat, ist offen. Statt der
englischen Fehlerseite steht dort ein Satz mit einem Knopf.

**Grenze:** Der Neustart ist nur mit einer Attrappe geprüft, lokal lässt er sich nicht
auslösen.

---

### E84: Höchstens 200 Anfragen an die KI am Tag. **entschieden**
Ein Gespräch war begrenzt (E45), die Zahl der Gespräche nicht. Ein Fehler in einer
Schleife oder ein weitergegebener Code hätte unbegrenzt kosten können. Jetzt zählt eine
kleine Tabelle mit, in derselben Anweisung wie der Beitrag. Verstellbar mit
`KI_ANFRAGEN_PRO_TAG`, abschalten geht nicht.

**Die Zahl ist eine Setzung:** rund neun Gespräche in voller Länge samt Auswertung. Stößt
der Nutzer an, ist sie falsch. Eine Auswertung zählt als eine Anfrage, auch wenn sie
einmal nachfragt.

**Verworfen: aus den Gesprächen zählen.** Ein Replay verwirft Beiträge, bezahlt sind sie
trotzdem.

---

### E85: Warten ist sichtbar und endet. **entschieden**
**Starten.** Der Knopf zeigt "Wird gestartet …" und nimmt keinen zweiten Tipp an.

**Gespräch.** Nach 12 Sekunden sagt die Seite, dass es länger dauert. Nach 75 Sekunden
lädt sie neu, und der Satz steht entweder im Verlauf oder wieder im Feld. Vorher hing sie
endlos, wenn die Verbindung unterwegs still verschwand. Der Server hat dann längst
aufgegeben (50 Sekunden, E64).

**Fremde Fehlerseiten,** etwa bei erreichter Tagesgrenze von Cloudflare, erschienen als
roher HTML-Text im Gespräch. Jetzt steht dort ein Satz.

**Auswertung.** Kommt die Nachfrage mehrmals nicht durch, steht das da, statt dass nur der
Zähler läuft.

---

### E86: iPhone und Safari sind mitgedacht, aber nicht auf dem Gerät geprüft. **entschieden**
E32 ging von Android aus. Geprüft wurde jetzt zusätzlich mit WebKitGTK 2.52, derselben
Engine wie in Safari, und an ihrem Quelltext. Drei Fehler kamen heraus:

**Mikrofon abgelehnt.** Das Textfeld blieb gesperrt, und es ging weder Sprechen noch
Tippen. Jetzt schaltet die Seite auf Tippen um und sagt, warum. Verweigert der Browser
den Start ganz, kommt eine Meldung. Vorher passierte sichtbar nichts.

**Vorlesen.** WebKit bleibt auf dem iPhone stumm, bis einmal direkt nach einem Tipp
gesprochen wurde. Die Antwort der Figur kommt aber später. Der Schalter sagt deshalb
sofort "Vorlesen ist an".

**Zurück und Vor.** WebKit holte die eingefrorene Seite aus dem Speicher, ohne die neuen
Beiträge, in acht von acht Versuchen. Ergänzt E67. Über https nimmt WebKit unsere Seiten
laut Quelltext davon aus, verlassen will sich die App darauf nicht.

**Höhe und Tastatur.** `100dvh` braucht nur die Offline-Seite. Alle anderen Seiten rollen
ganz normal und haben keine feste Höhe, die eine Tastatur zerdrücken könnte.

**Grenze:** Die Bildschirmtastatur, die Rückfrage zum Mikrofon und das Vorlesen auf einem
echten iPhone sind ungeprüft. Während die Figur antwortet, ist das Feld gesperrt. Das
Handy klappt die Tastatur dann vermutlich ein, und man tippt für den nächsten Satz
einmal neu ins Feld.

---

### E87: Die acht angenommenen Figuren sind freigegeben. **entschieden, 25.12.2026**
Der Nutzer hat alle acht Figuren mit `assumption: true` ausdrücklich freigegeben, ohne
Änderungen. Damit ist der Vorbehalt aus der Roadmap erledigt.

**Die Markierung bleibt.** Freigegeben heißt: Damit darf trainiert werden. Belegt sind die
Figuren dadurch nicht. Die Seite zum Durchgehen bleibt als Ort für das, was im Training
auffällt.

---

### E88: Die acht Figuren sind geschärft, und ein einzelner Fehltritt beendet kein Gespräch. **entschieden, 25.12.2026**
Auswahl, Namen, IDs und Startwerte sind unverändert. Geändert ist, wie die Figuren reagieren.

**Ausstieg.** Fünf der acht Figuren gingen schon nach einem Punkt Verlust, der
Bauunternehmer nach einem einzigen Beitrag ohne klaren Punkt. Bewertet wird ab zwei
Beiträgen, also gab es genau dann kein Feedback, wenn es am nötigsten war. Die Grenze
liegt jetzt mindestens zwei Punkte unter dem Startwert (ergänzt E53). Grobe Fehler dürfen
weiter sofort beenden: Wer in der Dating-Welt eine Grenze übergeht, steht auf 1, und das
Gespräch ist vorbei.

**Abgrenzung.** Der Tischler hat nie Software benutzt, der SHK-Betrieb ist damit
gescheitert. Ein Beispielsatz des Tischlers gehörte zum SHK-Betrieb. Die Büroleitung sagt
nicht von selbst, dass sie nicht entscheidet. Der Nachfolger sagt zu schnell ja. Der
Obermeister gibt seinen Namen nicht für Fremde her.

**Kanten.** Jede der acht Figuren hat jetzt mindestens ein Verhalten, das sie öffnet, und
eines, das sie verschließt, und dazu Beispielsätze für den Ton (`validate.py` prüft die
Sätze). Die direkte Figur nimmt ein Nein sofort an, vorher fehlte das im Szenario "Eine
eigene Grenze aussprechen".

**Prompt für alle 17 Figuren.** Geschäftlich Sie, in der Dating-Welt Du. Was im Szenario
schon geschehen ist, gilt als erlebt. "Nicht zu gewinnen" steht über dem Verhalten der
Figur. Werte ändern sich meist um einen Punkt, bei groben Fehlern um zwei bis drei.

**Grenze:** Die neuen Kanten sind Annahmen wie die Figuren selbst. Ob ein echtes Modell
sie gut spielt, zeigt erst `npm run smoke`.

---

### E89: Das Training läuft über vorbereitete Gespräche, ohne KI. **entschieden, 26.12.2026**
Auftrag des Nutzers, nach dem Vorbild seiner App flirt-coach. Statt eines freien Chats
wählt man je Schritt zwischen drei bis vier Antworten und sieht sofort, wie die Figur
reagiert, warum die Antwort wirkt und warum die anderen anders wirken.

**Umfang.** 41 Gespräche mit 151 Schritten: jedes der 26 Szenarien mit jeder seiner
Figuren, alle 17 Figuren kommen vor. Sie stehen in `knowledge/dialoge/`. `validate.py`
prüft Verweise, Prinzipien, Ton und dass die beste Antwort nicht an der Länge zu erkennen
ist. Ein Unit-Test geht jeden möglichen Weg durch.

**Ohne Wartezeit.** Der ganze Dialog ist beim Öffnen da, jede Wahl wirkt sofort, auch ohne
Netz. Gespeichert wird im Hintergrund.

**Feedback ist jetzt eine Regel.** Je Fähigkeit zählt die schwächste Wahl, mit ihrem
Wortlaut als Zitat. Die Sicherheit bleibt "niedrig": Ein Gespräch belegt wenig.

**Ersetzt:** E11 (Alternativen erst nach dem eigenen Versuch) in seiner alten Form. Vor der
Wahl sagt die App weiterhin nicht, welche Antwort die beste ist.

**Weggefallen:** freier Chat, verdeckter Zustand, Bewertung durch ein Modell, gemessene
Werte aus dem Transkript, Spracheingabe. Damit sind E18, E21, E40, E45, E53, E64 und E85
für das Training überholt. Vorlesen bleibt. Alte Gespräche bleiben lesbar.

**Preis.** Auswählen ist leichter als selbst formulieren, und nach einigen Durchgängen kennt
man die Antworten. Die Seite bittet deshalb, die Wahl laut zu sprechen. Dass das Training
auf echte Gespräche überträgt, ist nicht belegt, Missionen bleiben der Kern.

---

### E90: Die KI antwortet nur auf Rückfragen. **entschieden, 26.12.2026**
Je Schritt gibt es "Rückfrage an die KI" mit fertigen Fragen und einem eigenen Feld. Nur
ein Tipp darauf ruft Gemini auf. Der Prompt bekommt Lage, Verlauf, Antworten und das
vorbereitete Feedback mit, damit die KI ihm nicht aus Versehen widerspricht.

**Modell.** Standard ist `gemini-3.5-flash-lite`, nach einem Benchmark des Nutzers
(0,8 Sekunden Antwortzeit). `gemini-3.8-flash` war dort überlastet. `GEMINI_MODEL` ersetzt
den Namen ohne Änderung am Code. `MODEL_SIMULATION` und `MODEL_EVALUATION` gibt es nicht
mehr.

**0 EUR.** Der Key ist freiwillig, ohne ihn fehlt nur die Rückfrage. Höchstens 50 Rückfragen
am Tag (E84, vorher 200), gezählt vor dem Aufruf.

**Anthropic ist entfernt.** Dafür gab es keinen kostenlosen Weg, und zwei Abhängigkeiten
fallen weg (`@anthropic-ai/sdk`, `zod`). Ändert E36.

**Datenschutz.** Im kostenlosen Tarif darf Google die Texte verwenden (E37). Es gehen nur
noch die Frage und der vorbereitete Verlauf dorthin. Namen in der Frage lehnt die App ab,
soweit sie sie erkennt.

---

### E91: Tiefen-Audit. Strengere Prüfungen, kein neues Verhalten. **vorgeschlagen, 28.12.2026, Freigabe mit dem Pull Request**
Ein Durchgang durch die ganze Codebasis. Geändert ist nur, was ein Fehler war oder einen
verhindert. Am Ablauf des Trainings ändert sich nichts.

**Neuladen mitten im Speichern.** Beim Neuladen lebt die alte Seite kurz weiter und bekommt
die Antwort auf ihr Speichern. Sie löschte dann den Entwurf. Kannte der Server die Wahl beim
Rendern der neuen Seite noch nicht, stand die neue Seite ohne die Wahl da. Das war der
"einmalige Aussetzer" der Browsersuite: unter Last 37 von 70 Fenstern. Jetzt bleibt der
Entwurf liegen, sobald die Seite verlassen wird, und die neue Seite entscheidet. Kennt der
Server die Wahl, räumt sie ihn weg, sonst reicht sie ihn nach. Die Feedbackseite räumt ihn
nach dem Ende des Gesprächs weg, damit er nach einem Replay nichts Verworfenes zurückbringt.
Nicht geprüft: ob iOS die Ereignisse `beforeunload` und `pagehide` in jedem Fall meldet.
Bleiben sie aus, gilt das alte Verhalten, und die Wahl ist gespeichert, nur kurz nicht zu sehen.

**Formulare werden auf dem Server geprüft** (`src/lib/formwerte.ts`). Der Browser prüft
dasselbe vorher. Vorher nahm der Server jede Zahl an, eine Vorhersage von 99 auf einer Skala
bis 10 hätte die Kalibrierung verfälscht. Ein unbekannter Status ließ eine Mission
verschwinden, eine unbekannte Art einer Veranstaltung ließ die Seite abstürzen, auf der auch
ihr Löschknopf steht. `planEvent` fällt jetzt auf den Standard zurück.

**Die Tagesgrenze übersteht "Alles löschen".** Vorher löschte der Knopf auch den Zähler von
heute. Damit ließ sich die Grenze aus Regel 10 beliebig oft zurücksetzen. Der Zähler enthält
nur einen Tag und eine Zahl. Ältere Zähler gehen weiter mit.

**Rückfragen gehen mit ihrem Gespräch.** Läuft der Wortlaut eines Gesprächs ab, gehen auch
seine jüngeren Rückfragen (ergänzt E60). Vorher blieben sie bis zu ihrer eigenen Frist stehen.

**Lesen ist keine Server Action.** Vier Abfragen standen in `actions.ts` unter "use server"
und waren damit vom Browser aus aufrufbar. Sie liegen jetzt in `src/lib/lesen.ts`. Eine davon
war unbenutzt und ist entfernt.

**Statische Dateien darf der Browser behalten** (`public/_headers`). Die Navigation lädt jede
Seite neu (E67). Ohne den Eintrag fragte der Browser bei jedem Seitenwechsel für rund zehn
Dateien nach, ob sie noch stimmen. Sie tragen einen Hash im Namen und ändern sich nie. Seiten,
Service Worker und Manifest bleiben, wie sie waren.

**TypeScript ist strenger.** Neu: `noUncheckedIndexedAccess`, `noImplicitOverride`,
`noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`.
Bewusst nicht: `exactOptionalPropertyTypes` und `noPropertyAccessFromIndexSignature`. Sie
hätten Dutzende Stellen geändert, ohne einen Fehler zu finden.

**Kleineres.** Speichern hört nach "Zugang abgelaufen" auf, es alle 15 Sekunden zu
versuchen, die Wahl bleibt im Entwurf. Die Suche nach einer Stimme endet, sobald eine da ist.
Die Rückfrage hat dieselbe Obergrenze für den Weg wie das Speichern. Die Marken um die Frage
im Prompt lassen sich aus der Frage heraus nicht schließen, das ist eine Hürde, keine
Garantie. Jede Seite hat einen eigenen Titel, der Tagesplan sagt Vorleseprogrammen, was
erledigt ist, die Offline-Seite hat eine einzige Hauptüberschrift.

**Bewusst nicht geändert.** Die Links der Navigation laden weiter ganz neu (E67). Die
Abfragen der Seiten laufen weiter nebeneinander statt in einem Stapel: Ob ein Stapel bei
Cloudflare schneller wäre, ließ sich lokal nicht messen. Ein Tipp auf eine Antwort, bevor
React bereit ist, geht weiter verloren (E62 deckt nur Formulare).

**Von Felix bestätigt am 28.12.2026.** Der Tageszähler bleibt bei "Alles löschen" erhalten.
Für Rückfragen gilt Free Tier (E90, 0 EUR). Das geht der Vorgabe Paid Tier aus E37 vor.

---

### E92: Barrierefreiheit wird gemessen. **vorgeschlagen, 30.12.2026, Freigabe mit dem Pull Request**
Eine fünfte Browsersuite prüft WCAG 2.2 AA, soweit sich das messen lässt: axe-core auf jeder
Seite und durch ein ganzes Training mit Replay, hell und dunkel, bei 1280 und 360 px. Dazu
eigene Regeln, die axe nicht kennt. axe-core ist nur eine Entwicklungsabhängigkeit und kommt
nicht in den Worker.

**Behoben.**
- Ränder von Eingabefeldern hatten 1,3 zu 1 Kontrast, gefordert sind 3 zu 1 (1.4.11).
- Beim Fragen an die KI verlor der Knopf den Fokus. Mit Tastatur oder Vorleseprogramm stand
  man danach am Seitenanfang (2.4.3).
- Pflichtfelder waren erst beim Absenden zu erkennen (3.3.2).
- Nur Leerzeichen im Pflichtfeld meldete der Browser als falsches Format, ohne zu sagen,
  welches gilt (3.3.3).
- Die installierte App war auf Hochformat festgelegt (1.3.4). Jetzt dreht sie sich mit.
- Nach einem falschen Zugangscode nennt das Feld selbst den Grund (3.3.1).

**Grenze.** Ein Programm findet nur einen Teil der Hürden. Mit einem echten Vorleseprogramm ist
die App nie geprüft worden. "Grün" heißt nicht "konform".

**Durchgang durch alle Kriterien, 31.12.2026.** Ein Fund: Mit der letzten Antwort verschwand der
Schalter zum Vorlesen, während die Figur noch sprach (1.4.2). Er bleibt jetzt stehen. Beim
Gegenlesen fielen neun vergessene Kriterien auf, darunter ein zweiter Fund: Zu den
Trainingsfiguren führte nur ein einziger Weg (2.4.5). Jetzt geht es auch von "Training" dorthin.

| Wie geprüft | Kriterien |
|---|---|
| axe, auf jeder Seite | was axe zu A und AA kennt, etwa Kontrast, Namen, Rollen, Sprache, Zielgröße |
| eigener Browsertest | 1.3.4, 1.4.2, 1.4.4, 1.4.10, 1.4.11 (Feldränder), 1.4.12, 2.1.1, 2.1.2, 2.4.2, 2.4.3, 2.4.7, 3.3.1 bis 3.3.4 |
| am Code gelesen, kein Test | 1.3.3 (Hinweise nennen auch den Namen, nicht nur "unten"), 1.4.1 (Farbe steht nie allein), 1.4.13 (nichts klappt beim Darüberfahren auf), 2.1.4 (keine Tastenkürzel), 2.2.1 (keine Zeitgrenze bei der Eingabe), 2.4.5, 2.4.6, 2.4.11 (nichts Schwebendes verdeckt den Fokus), 2.5.1 (keine Gesten), 2.5.2, 2.5.3, 2.5.7 (kein Ziehen), 3.2.1 bis 3.2.4, 3.3.7 (nichts wird zweimal gefragt), 3.3.8 (Passwortmanager und Einfügen gehen) |
| trifft nicht zu | 1.2 (keine Videos oder Aufnahmen), 1.4.5 (keine Textbilder), 2.3.1 (nichts blinkt), 2.5.4, 3.2.6 (keine Hilfefunktion) |
| offen | 1.3.1, 1.3.2 und 4.1.3 mit einem echten Vorleseprogramm, alles auf einem echten Handy |

---

### E93: Deutsche Wörter in der Oberfläche. **vorgeschlagen, 30.12.2026, Freigabe mit dem Pull Request**
Fachwörter und Anglizismen sind ersetzt, wo es ein gebräuchliches deutsches Wort gibt. Ein
Browsertest sucht auf allen Seiten und durch ein ganzes Training nach den alten Wörtern.

| Vorher | Jetzt |
|---|---|
| Replay | neuer Versuch, neu spielen |
| Transkript | Gesprächsverlauf |
| Kalibrierung | Erwartung und Wirklichkeit, Vorhersagen |
| Auflösen (Mission) | Ergebnis speichern |
| Level | Stufe |
| Business Transition, Discovery, Follow-up | Übergang zum Geschäftlichen, Bedarf erfragen, Nachfassen |
| Ambiguitätstoleranz, Fragen kalibrieren | Ungewissheit aushalten, Fragen dosieren |
| Modellaufrufe | Anfragen an die KI |
| Befund | Stelle, Feedback |

**Bleibt.** "Feedback" und "Networking" sind geläufig. "Event" bleibt nur in der Navigation:
Mit "Veranstaltung" bräche sie bei 360 px in eine zweite Zeile. Im Code und in dieser
Dokumentation heißen die Dinge weiter wie bisher, die Kennungen ändern sich nie (Regel 6).

**Auch behoben.** Die Reflexionsseite erklärte sich mit einer "Simulation", die es seit E89
nicht mehr gibt. Missionsvorlagen zeigten interne Notizen mit Verweis auf eine Datei im
Repository. Einzahlfehler wie "1 gemessene Modellaufrufe" sind weg.

**Wirkt erst nach dem Deployment.** Namen von Fähigkeiten, Missionen und Szenarien liegen in
der Datenbank und kommen mit `npm run deploy` dorthin.

---

### E94: Übersichten laden nur, was sie zeigen, und Regeln mit echter Datenbank im Unit-Test. **vorgeschlagen, 30.12.2026, Freigabe mit dem Pull Request**
**Befund.** Gemessen mit 365 erfundenen Gesprächen im gebauten Worker, lokal: Die Startseite
brauchte im Median 80 ms. Sie lud bei jedem Aufruf jeden eigenen Satz und die Texte aller
Auswertungen, baute für jedes Datum einen neuen Formatierer und rechnete "heute" für jeden
Eintrag neu aus.

**Jetzt.** Start- und Trainingsseite holen nur Werte und die Beiträge noch offener Gespräche.
Formatierer entstehen einmal. Lokal gemessen: Startseite 43 statt 80 ms, Training 29 statt
42 ms. Wie viel es bei Cloudflare ausmacht, ist nicht gemessen.

**Auch behoben.** Ein gestern begonnenes Gespräch, das heute zu Ende ging, zählt im Tagesplan
als heute geübt.

**Tests.** `src/engine/__tests__/testdatenbank.ts` stellt eine SQLite im Arbeitsspeicher mit den
echten Migrationen bereit. Damit laufen Speichern, Rückfragen, Aufbewahrungsfrist, Missionen,
Reflexion und Löschen jetzt auch als Unit-Tests. Die Eigenheiten von D1 prüfen weiter die
Browsersuiten.

---

### E95: Das Zitat kommt aus dem Transkript, und Getipptes bleibt beim Warten auf die KI. **vorgeschlagen, 30.12.2026, Freigabe mit dem Pull Request**
**Befund 1.** Das Zitat in der Auswertung kam aus dem Dialog, das Transkript aus der Datenbank.
Wird ein Dialog überarbeitet, während jemand mittendrin ist, zitierte die Auswertung einen
Satz, der im Transkript nicht steht. Das verletzt Regel 1.

**Jetzt.** Steht der Beitrag schon im Transkript, gilt dessen Wortlaut.

**Befund 2.** Kam die Antwort der KI, leerte die Seite das Feld, auch wenn dort schon die
nächste Frage stand. Wer beim Warten weiterging, fand die beantwortete Frage dort noch einmal vor.

**Jetzt.** Geleert wird nur, wenn im Feld noch die beantwortete Frage steht.

**Texte.** Alle 41 Gespräche sind einmal ganz gelesen. 28 Stellen sind berichtigt: Doppelpunkt
vor wörtlicher Rede, einmal "du" statt "Sie", schiefe Sätze. Aussage und Wirkung der Antworten
sind gleich geblieben.

**Tests.** Export und "Alles löschen" werden gegen die Tabellen der Datenbank selbst geprüft. Eine
neue Tabelle mit eigenen Daten fällt auf, bis sie in beidem steht. Anmeldung und `/api/health`
haben jetzt eigene Unit-Tests.

**Offline-Seite.** "Andere Übung" tauschte den Text, ohne dass ein Vorleseprogramm davon
erfuhr. Jetzt wird die neue Übung angesagt (WCAG 4.1.3).

**Testlücken.** In Kopien der Kernlogik sind 368 kleine Fehler eingebaut worden, etwa "kleiner"
statt "kleiner gleich". 81 davon bemerkte kein Unit-Test. Die Stellen, die zählen, prüft jetzt
`src/engine/__tests__/luecken.test.ts`. Ein Fehler in der App war nicht dabei.

### E96: Ein Doppeltipp zählt im Training einmal. **vorgeschlagen, 31.12.2026, Freigabe mit dem Pull Request**
**Befund.** Nach "Weiter" stehen die nächsten Antworten sofort unter dem Finger. Ein Doppeltipp
wählte im Browsertest fast immer eine davon ungewollt. Im Gespräch lässt sich das nicht
zurücknehmen, und die Auswertung zitiert dann etwas, das niemand sagen wollte. Dasselbe geschah
nach "Diese Stelle neu spielen" in 15 von 20 Versuchen und beim Start in 3 von 20. Dort liegt
der erste Tipp noch auf der Seite davor, deshalb merkt sich die ganze App die letzten zwei.

**Jetzt.** Ein zweiter Tipp innerhalb einer halben Sekunde an derselben Stelle zählt nicht. Halbe
Sekunde und 40 Pixel sind geschätzt, nicht gemessen. Tastatur und Vorleseprogramm sind nicht betroffen.

**Kontrastmodus von Windows.** Er blendet Hintergründe aus. Die gewählte Trainingswelt und die
eigene Antwort haben dort jetzt einen eigenen Rahmen.

**Pakete.** `npm audit` meldete am 31.12.2026 neue Funde in `ws` und `glob`. Beide stecken nur in
Werkzeugen für Entwicklung und Build. Zwei Einträge unter `overrides` heben sie auf behobene Fassungen.

### E97: Auch im Training zählt ein Tipp, bevor die Seite bereit ist. **vorgeschlagen, 31.12.2026, Freigabe mit dem Pull Request**
**Befund.** Beim ersten Besuch über ein nachgestelltes langsames Netz standen die Antworten nach
1,2 Sekunden da, reagierten aber erst nach 4,9. Ein Tipp dazwischen blieb ohne jede Wirkung.

**Jetzt.** Der letzte Tipp wird gemerkt, der Knopf zeigt es, und die Wahl wird nachgeholt. Dasselbe
gilt für Rückfragen. Es ist der Weg, den die Formulare seit E62 gehen (`app/frueh.ts`).
Eine Wahl, die noch als Entwurf auf dem Gerät liegt (E55), geht dem frühen Tipp vor.

### E98: Die Offline-Seite bricht ihr Laden nicht ab. **vorgeschlagen, 31.12.2026, Freigabe mit dem Pull Request**
**Befund.** Sie fragt alle vier Sekunden nach dem Server und lädt neu, sobald er antwortet. Dauerte
das Laden länger als vier Sekunden, brach die nächste Nachfrage es ab. In 26 Sekunden geschah das
fünfmal, und "Keine Verbindung" blieb stehen, obwohl es eine gab.

**Jetzt.** Nach der ersten Antwort lädt sie und fragt erst nach 20 Sekunden wieder, falls das Laden
still stehen bleibt. Der Knopf "Erneut versuchen" bleibt. Scheitert das Laden, erscheint die Offline-Seite neu und fragt wieder.

### E99: Auch Formulare und der Startknopf warten nicht endlos. **vorgeschlagen, 31.12.2026, Freigabe mit dem Pull Request**
**Befund.** Blieb die Verbindung beim Speichern, Löschen oder Starten still stehen, kam nie eine
Meldung, und ein zweiter Tipp zählte nicht. Außerdem erschien "Wird gespeichert …" nie.

**Jetzt.** Die Meldung ist da. Nach 20 Sekunden steht dort, dass der Server nicht antwortet, mit
einem Knopf zum Neuladen. Angefangener Text bleibt als Entwurf (E55), und ein Eintrag, der doch
ankam, entsteht beim zweiten Senden nicht doppelt (E62). Es ist dieselbe Frist wie im Training (E85).

**Alles löschen** räumt zuerst den Browser auf, dann den Server. Sonst blieben angefangene Notizen
liegen, wenn die Antwort verloren geht. Scheitert das Löschen, sind die Entwürfe trotzdem weg: Wer
LÖSCHEN eintippt, will das.

---

### E100: Ohne Netz abgeschickt führt zur eigenen Offline-Seite. **vorgeschlagen, 31.12.2026, Freigabe mit dem Pull Request**
**Befund.** Ein Tipp auf einen Startknopf ohne Netz, bevor React bereit ist, endete auf der leeren
Fehlerseite des Browsers. Von dort ging es auch mit Netz nicht von selbst weiter. Der Service Worker
fing nur Seitenaufrufe ab, keine Formulare, die der Browser selbst abschickt. Gefunden mit
zufälligem Tippen auf einem gebremsten Gerät.

**Jetzt.** Der Service Worker leitet so ein Formular ohne Netz auf dieselbe Seite um. Dort steht die
Offline-Seite, und mit Netz kommt die Seite von selbst zurück. Der Start selbst wird nicht
nachgeholt, man tippt noch einmal.

---

## Noch nicht behandelt

- Datenschutzarchitektur im Detail
- Aufbewahrungsfristen für Rohtranskripte
