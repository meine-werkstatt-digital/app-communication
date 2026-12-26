# Datenmodell

**Status: Entwurf. Noch nicht entschieden.**
Wird in Phase 4 (Knowledge Base) finalisiert.

Feldnamen englisch, Inhalte deutsch. Siehe Entscheidung E8.

---

## Zwei getrennte Bereiche

```
WISSENSBASIS                      NUTZERDATEN
kuratiert, versioniert            entsteht durch Nutzung
                                  personenbezogen, löschbar

sources                           user_sessions
principles                        session_turns
skills                            evaluations
subskills                         replays
exercises                         missions
scenarios                         mission_calibrations
personas                          reflections
dialogs (E89)                     rueckfragen (E90)
evaluation_criteria               training_plans
common_mistakes
coaching_suggestions
mission_templates
```

Die Trennung ist wichtig: Die Wissensbasis kann versioniert, exportiert und
geprüft werden. Die Nutzerdaten müssen vollständig löschbar sein.

---

## Nachvollziehbarkeit der Kette

Kernanforderung: Bei jeder fachlich begründeten Trainingsempfehlung muss
nachvollziehbar bleiben, woher sie kommt.

```
source ──► principle ──► skill ──► exercise ──► evaluation_criterion
                │                                      │
                └──────────► common_mistake            │
                                                       ▼
                                                  evaluation
                                                (im Feedback referenziert)
```

Praktisch: Jede Feedback-Aussage trägt intern eine `principle_id`. Der Nutzer
sieht sie nicht während der Simulation, kann sie aber jederzeit aufklappen.
Wissenschaftliche Quellenangaben während des Trainings sind ausdrücklich nicht
erwünscht.

---

## Wissensbasis

### sources
```
id, title, authors, year, publication, url,
type          wiss | meta | fachbuch | bestseller | firmendaten
evidence      E1 | E2 | E3 | E4 | E5
relevance     1..10
notes         Einordnung, Vorbehalte, Integritätshinweise
```

### principles
```
id, code            P1, P2, ...
statement           eine Aussage, ein Satz
evidence            E1..E5
source_ids          n:m zu sources
domain              conversation | exposure | learning | business | dating
is_myth             bool, für die Mythenliste
counter_statement   was stattdessen gilt, wenn is_myth
```

### skills
```
id, code            M2, W0, B1, ...
name, description, why_it_matters
layer               state | mechanics | perception | goal
level_beginner, level_advanced, level_expert
common_mistakes     n:m
positive_indicators, negative_indicators   Text-Arrays
depends_on          n:m auf skills
is_machine_measurable  bool
mvp_scored          bool
```

`is_machine_measurable` ist wichtig: Nur wenige Skills lassen sich zuverlässig
aus dem Transkript messen (zum Beispiel Boomerasking, Redeanteil,
Anschlussfragenquote). Der Rest braucht ein Sprachmodell-Urteil und ist
entsprechend unsicherer. Das Feld verhindert, dass wir Präzision vortäuschen.

### scenarios
```
id, world           networking | business | sales | social | dating | difficult | high_status
title, situation_description
goal                was in dieser Situation gelingen soll
target_skills       genau 1 bis 3 skill_ids
is_winnable         bool, siehe unten
has_business_goal   bool, siehe unten
difficulty          1..5
```

`has_business_goal = false` markiert neutrale Szenarien ohne geschäftliches Ziel
(Kaffeeschlange, Nachbartisch, Raucherecke, Pause). Sie trainieren dieselben
Skills M1 bis M7 ohne den Druck, auf Business kommen zu müssen. Entscheidung E16.

`is_winnable = false` markiert Szenarien, die per Design nicht zu gewinnen sind.
Die richtige Antwort ist dort, das zu erkennen und sauber auszusteigen. Siehe
`docs/06-trainingsmethodik.md`.

### personas
```
id, name, role, short_description
initial_state       JSON, die Parameter aus docs/07-architektur.md
state_dynamics      Regeln, wie der Zustand auf Nutzerverhalten reagiert
exit_threshold      ab wann die Figur das Gespräch beendet (Sonderfall: E53)
```

### evaluation_criteria
```
id, skill_id, principle_id
question            was genau geprüft wird
positive_example, negative_example
measurable          machine | model_judgment
```

---

## Nutzerdaten

### user_sessions
```
id, user_id, scenario_id, persona_id
started_at, ended_at
target_skill_ids    die 1 bis 3 Dimensionen dieser Session
ended_by            user | persona_exit | timeout
```

### session_turns
```
id, session_id, turn_index
speaker             user | persona
content
modality            text | voice
response_time_ms    für Voice und für den Zeitdruck im Textmodus
persona_state       JSON-Snapshot nach diesem Zug
is_replay_of        turn_id oder null
```

`modality` und `response_time_ms` existieren ab Tag 1, damit Voice später kein
Umbau ist. Siehe Entscheidung E1.

### evaluations
```
id, session_id, skill_id, principle_id
observation         was passiert ist
quote               wörtliches Zitat aus dem Nutzertext, Pflichtfeld
next_step           genau eine Sache
source              machine | model_judgment
confidence          low | medium | high
score               1..10 oder null, siehe unten
```

`score` wird berechnet und gespeichert, erscheint aber nicht im sichtbaren
Feedbacktext. Sichtbar nur nach bewusstem Aufklappen, erst ab einer Mindestzahl
von Sessions pro Dimension, und immer zusammen mit Sicherheit und
Datenbasis. Entscheidung E14.

`quote` ist Pflichtfeld. Ohne Beleg keine Feedback-Aussage.
Siehe `docs/06-trainingsmethodik.md`, Regel 1.

### missions
```
id, user_id, mission_template_id
trigger             "wenn ich morgen die Messehalle betrete"
location            "Messe Leipzig, Garderobe"
action              "frage ich die erste Person, ob sie zum ersten Mal hier ist"
due_at, status      open | done | skipped
```

Alle drei Textfelder sind Pflicht. Ohne sie wird die Mission nicht gespeichert.
Grundlage: Implementierungsintentionen, Prinzip P7.

### mission_calibrations
```
id, mission_id
predicted_rejection_pct      Vorhersage vorher
predicted_discomfort         1..10, vorher
predicted_fear               Freitext, vorher
actual_outcome               Freitext, nachher
actual_discomfort            1..10, nachher
fear_materialized            bool, nachher
```

Die Kernfunktion des Kalibrierungstrainings. Siehe `docs/06-trainingsmethodik.md`.

### reflections
```
id, user_id, occurred_at
situation, person_role       Rolle, nie Name
opener, what_worked, what_was_hard, where_stuck
what_i_wanted_to_say, outcome, own_feeling
read_interest_estimate       eigene Einschätzung des Interesses, 1..10
read_interest_actual         tatsächliches Ergebnis, später nachgetragen
read_resolved_at             wann nachgetragen wurde, oder null
```

Die drei `read_*`-Felder sind die Trainingsform für Skill W1. Signalerkennung
wird ausschließlich hier trainiert, nie in der Simulation. Entscheidung E15.
Die App wertet die Differenz zwischen Einschätzung und Realität über Zeit aus.

`person_role` statt `person_name`: Das Formular erzwingt, dass keine
personenbezogenen Daten Dritter gespeichert werden. Siehe
`docs/07-architektur.md`.

### dialogs (Wissensbasis, E89)
```
id                  scenario_id:persona_id
scenario_id, persona_id
steps               JSON: Schritte mit Antworten, Reaktion, Begründung, Ziel
```

### rueckfragen (E90)
```
id, session_id, step_id
question            die Frage des Nutzers
answer              die Antwort der KI
input_tokens, output_tokens
created_at
```

`session_turns.option_id` nennt die gewählte Antwort. Leer bei Beiträgen des Nutzers heißt:
freies Gespräch von vor E89. Nur dafür gibt es noch `persona_state`, `modality`,
`response_time_ms` und die Tabelle `evaluation_jobs`.

### ki_anfragen
```
tag                          Kalendertag in deutscher Zeit, JJJJ-MM-TT
anzahl                       Anfragen an die KI an diesem Tag
```

Die Tagesgrenze (E84). Kein Inhalt, kein Bezug zu einem Gespräch.

### Fortschritt je Fähigkeit

Keine Tabelle. Er wird beim Lesen aus `evaluations` gerechnet (E79) und kann
deshalb nie davon abweichen:
```
dataPoints           Anzahl zugrundeliegender Sessions
estimate             Wert oder null
confidence           low | medium | high | insufficient
```

`confidence = insufficient` ist ein gültiger und häufiger Zustand. Die UI muss
ihn darstellen können. Ein Wert aus einem einzigen Gespräch ist Rauschen.

---

## Offene Fragen

- Verschlüsselung: feldweise oder auf Datenbankebene
- Aufbewahrungsfrist für `session_turns`
- Mindestzahl an Sessions, ab der ein `score` sichtbar werden darf
