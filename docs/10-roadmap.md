# Roadmap

> **Historisch.** Seit E89 läuft das Training ohne KI-Simulation.

Reihenfolge, nicht Termine. Jede Stufe endet mit einer Entscheidung, nicht mit
einem Datum.

---

## Erledigt: Phase 3, Kompetenzmodell final

Die drei offenen Entscheidungen sind geklärt (E14 bis E16 in
`docs/01-entscheidungen.md`). `docs/05-kompetenzmodell.md` ist final.

---

## Erledigt: Phase 4, Knowledge Base Networking und Business

Schema finalisieren, dann Inhalte für **eine** Trainingswelt: Networking und
Business.

Konkret zu erstellen:
- 20 bis 25 Prinzipien mit Quellenreferenz (Rohfassung liegt in
  `docs/04-evidence-map.md` vor)
- 8 bis 10 Skills mit Levelbeschreibungen (Rohfassung in
  `docs/05-kompetenzmodell.md`)
- 10 bis 15 Szenarien, davon ein Teil nicht gewinnbar und mindestens vier ohne
  geschäftliches Ziel (E16)
- 8 bis 12 Personas mit Zustandsparametern und Ausstiegsschwellen
- Bewertungskriterien für die maschinell messbaren Dimensionen
- 20 bis 30 Mission-Vorlagen über acht Level

Umgesetzt in `knowledge/`, geprüft durch `knowledge/validate.py`:
25 Quellen, 20 Prinzipien plus 8 Mythen, 18 Skills, 10 Personas,
15 Szenarien, 11 Bewertungskriterien, 12 Missionsvorlagen.

**Offener Vorbehalt:** 7 der 10 Personas beruhen auf Annahmen über den
deutschen Handwerksmarkt, nicht auf Recherche. Sie sind im YAML einzeln als
`assumption: true` markiert und vom Nutzer zu prüfen, bevor auf ihrer Basis
trainiert wird. **Erledigt:** Inzwischen sind es acht, alle am 25.12.2026
freigegeben (E87).

---

## Erledigt: Phase 5, MVP gebaut

Umfang siehe `docs/09-mvp.md`. Erst hier Code.

Reihenfolge innerhalb der Phase:
1. Datenmodell und Wissensbasis einspielen
2. Simulation Call plus Chat-Oberfläche mit Antwortzeit
3. Evaluation Call plus Feedback-Ansicht
4. Replay
5. Missionen und Kalibrierungsschleife
6. Reflexionsformular

Punkte 5 und 6 sind die einfachsten und gleichzeitig die wirksamsten. Falls die
Zeit knapp wird, werden sie zuerst gebaut, nicht zuletzt.

**Stand:** Alle sechs Punkte sind gebaut. 38 Unit-Tests und 9 Browsertests
laufen grün. Simulation und Bewertung sind noch nie gegen die echte API
gelaufen, weil in der Entwicklungsumgebung kein Key vorhanden war. Der erste
Durchlauf erfolgt mit `npm run smoke`.

---

## Jetzt: Phase 6, erster echter Durchlauf

1. Zu Cloudflare bringen: drei Befehle in `HANDOVER.md`, Teil A
2. `GEMINI_API_KEY` setzen
3. `npm run smoke`: prüft, ob die Figur sinnvoll reagiert, ob der verdeckte
   Zustand tatsächlich fällt, und ob jeder Feedback-Beleg wörtlich im
   Transkript steht
4. Vier Wochen benutzen, dann bewerten

---

## Phase 6: Vier Wochen benutzen, dann bewerten

Kein neues Feature vor dieser Auswertung.

Bewertungsfragen:
- Wie viele reale Missionen wurden abgeschlossen?
- Weicht die Vorhersage in der Kalibrierung inzwischen weniger von der Realität ab?
- Welche Feedback-Aussagen haben tatsächlich etwas verändert?
- Welche Simulationen fühlten sich falsch an?

---

## Danach, nach Nutzen sortiert

### Voice
**Gebaut, erste Stufe.** Spracheingabe über die Web Speech API des Browsers,
ohne zusätzlichen Dienst und ohne Kosten. Sprechtempo und Füllwörter werden
ausgewertet, Audio wird nirgends gespeichert. Siehe E30.

Die Sprachausgabe der Figur ist gebaut, abschaltbar und läuft auf dem Gerät
(E44).

Offen: Pausen innerhalb eines Beitrags (die
Spracherkennung liefert Text, keine Zeitstempel pro Wort), und eine serverseitige
Erkennung als datenschutzfreundlichere Alternative.

### Event Preparation Mode
**Gebaut, vorgezogen.** Veranstaltung eintragen, daraus entstehen bis zu drei
Trainings in aufsteigender Schwierigkeit, zwei Missionen für den Tag selbst und
eine Erinnerungsliste mit Prinzip-Referenzen. Ohne Modellaufruf, siehe E24.

Zuschnitt anhand eines freiwilligen Freitexts zum Teilnehmerkreis: gebaut, als
Stichwortregel ohne Modellaufruf. Die Zuordnung ist eine Annahme.

Offen: Einlesen einer Teilnehmerliste.

### Trainingswelt 2: Dating und Social
**Gebaut.** 11 Szenarien, 7 Personas, 5 Bewertungskriterien, 7 Missionen.
Schwerpunkt auf expliziter Kommunikation und dem Umgang mit einem Nein.

Zwei Gestaltungsregeln, die konsequent durchgehalten sind:
- Keine Figur belohnt Beharrlichkeit nach einem Nein.
- Kein Kriterium bewertet, ob die Figur anbeißt.

Signale zu deuten bleibt aus der Simulation ausgeschlossen, Unsicherheit
sprachlich aufzulösen wird trainiert. Siehe E27.

### Coach Call und Skill Map
Erst wenn genug Sessions vorliegen, dass Muster nicht Rauschen sind.

### Trainingswelt 3 und weitere
Sales, Difficult, High Status, Smalltalk.

---

## Bewusst nicht auf der Roadmap

- native iOS- und Android-Apps
- Community, Leaderboards, öffentliche Profile
- Avatare, VR
- Videoanalyse, Mimikerkennung
- Multi-User-SaaS

Wird erst erwogen, wenn der MVP für einen Nutzer nachweislich funktioniert.
