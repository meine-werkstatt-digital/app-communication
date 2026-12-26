# Produktprinzipien

Kurzfassung für Änderungen an dieser App. Die Langfassung steht in
`docs/00-produktvision.md`, `docs/01-entscheidungen.md` und `CLAUDE.md`.

## Für wen

Ein Nutzer: CEO eines Unternehmens, das Automatisierung und GoHighLevel mit KI
an Handwerksbetriebe verkauft. Trainiert werden Networking, Business Transition
und Discovery, später Dating und Social. Trainingszeit etwa 15 Minuten täglich.
Nutzung vor allem vom Handy, oft kurz vor einer Veranstaltung.

## Wozu

Die App soll reale Gespräche verbessern. Maßstab ist die Zahl abgeschlossener
Missionen in der echten Welt, nicht die Zahl der Trainingssessions.
Die Simulation ist Zulieferer für die echte Welt, nicht der Trainingsort.
Grundlage: `docs/00-produktvision.md` und `docs/06-trainingsmethodik.md`.

## Trainingsprinzipien

Die belegten Prinzipien P1 bis P20 und die Mythen M1 bis M8 stehen in
`knowledge/principles.yaml`. Quellen und Evidenzstufen stehen in
`docs/04-evidence-map.md`. Hier werden sie nicht wiederholt.

Regeln dazu:

- Trainingsinhalte brauchen eine Prinzip-Referenz.
- Ein Prinzip ohne `source_ids` gehört nicht in `principles.yaml`.
- IDs in `knowledge/*.yaml` sind ASCII und ändern sich nie.
- Mythen dürfen in der App nicht als Fakt auftauchen.

## Produktregeln

- Nutzen vor Umfang. Lieber wenige Funktionen, die im Alltag tragen.
- Ein Mensch entscheidet. Die KI schlägt vor und bewertet. Sie handelt nicht
  nach außen.
- Nichts erfinden. Unsicheres als `[UNSICHER]`, Lücken als `[OFFEN]`.
- Reicht die Datenlage nicht, sagt die App das. Kein erfundener Trend.
- Jede Feedback-Aussage braucht ein wörtliches Zitat aus dem Nutzertext.
- Keine Zahlen im sichtbaren Feedbacktext. Werte sind aufklappbar und tragen
  ihre Datenbasis.
- Reale Personen nur mit Rolle, nie mit Namen.
- Kein Modellaufruf, wo eine Regel reicht.
- In der Welt dating_social wird nie bewertet, ob die Figur anbeißt.
- Keine Eurobeträge in der App. Verbrauch wird in Tokens gezeigt.
- Jeder Modellaufruf hat eine Obergrenze.
- Wenig Text, einfache Sprache, Deutsch.

Die zehn unverhandelbaren Regeln stehen in `CLAUDE.md`. Getroffene
Entscheidungen stehen in `docs/01-entscheidungen.md`. Beides ohne Anlass nicht
umwerfen.

## Was die App nicht ist

- kein Wissensvermittler
- keine Quiz-App
- kein Chatbot-Begleiter
- kein Pickup- oder Manipulationssystem
- keine Gamification-Hülle um Kommunikationsinhalte

## Weiterlesen

- `docs/00-produktvision.md`
- `docs/01-entscheidungen.md`
- `docs/06-trainingsmethodik.md`
- `docs/11-nutzerprofil.md`
- `knowledge/principles.yaml`
- `CLAUDE.md`
