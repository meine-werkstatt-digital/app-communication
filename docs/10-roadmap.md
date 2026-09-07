# Roadmap

Reihenfolge, nicht Termine. Jede Stufe endet mit einer Entscheidung, nicht mit
einem Datum.

---

## Erledigt: Phase 3, Kompetenzmodell final

Die drei offenen Entscheidungen sind geklärt (E14 bis E16 in
`docs/01-entscheidungen.md`). `docs/05-kompetenzmodell.md` ist final.

---

## Jetzt: Phase 4, Knowledge Base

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

**Blockiert durch:** das Geschäftsprofil, siehe `docs/11-nutzerprofil.md`.
Ohne das lassen sich Discovery-Szenarien nicht schreiben.

---

## Phase 5: MVP bauen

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
Der wichtigste nächste Schritt, weil er das größte Risiko adressiert (R1 in
`docs/09-mvp.md`). Das Datenmodell ist darauf vorbereitet.

Beinhaltet später: Sprechtempo, Pausen, Füllwörter.

### Event Preparation Mode
Vor einem konkreten Event ein zugeschnittenes Training: Gesprächseinstiege,
relevante Situationen, Networking-Ziele, Business Transition, Kontaktabschluss.

Priorität steigt, sobald ein konkreter Termin ansteht.

### Trainingswelt 2: Dating und Social
Mit dem in `docs/05-kompetenzmodell.md` beschriebenen Schwerpunkt auf expliziter
Kommunikation. Signalerkennung wird nach E15 ausschließlich über die
Reflexionsschleife trainiert, nicht in der Simulation.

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
