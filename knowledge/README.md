# Knowledge Base

Die kuratierte Wissensbasis der App, getrennt von den Nutzerdaten.
Wird später in die Datenbank eingespielt. Schema siehe `docs/08-datenmodell.md`.

## Warum YAML und nicht JSON

Diese Dateien werden von Hand gelesen und bearbeitet. Sie enthalten viel
deutschen Fließtext über mehrere Zeilen. In JSON wäre das mit escapten
Zeilenumbrüchen unlesbar. Preis dafür ist eine kleine Abhängigkeit beim
Einspielen. Bewusst akzeptiert.

## Dateien

| Datei | Inhalt |
|---|---|
| `sources.yaml` | Quellen mit Evidenzstufe |
| `principles.yaml` | P1 bis P20, die belegten Trainingsprinzipien |
| `skills.yaml` | das Kompetenzmodell, maschinenlesbar |
| `scenarios-*.yaml` | Trainingssituationen, eine Datei je Welt |
| `dialoge/*.yaml` | die vorbereiteten Gespräche, eine Datei je Szenario |
| `personas.yaml` | Gesprächsfiguren mit verdecktem Zustand |
| `evaluation-criteria.yaml` | woran eine Session bewertet wird |
| `missions.yaml` | Vorlagen für Aufgaben in der echten Welt |

## Abdeckung

Vollständig: **networking_business** und **dating_social**, jedes Szenario mit jeder
seiner Figuren.

## Ein Gespräch

```yaml
scenario: sc_kaffeeschlange
dialogs:
  - persona: per_tischler_skeptisch
    steps:
      a:                      # der erste Schritt ist der Anfang
        scene: Was gerade zu sehen ist, freiwillig
        line: Was die Figur sagt, freiwillig
        skill: M1             # Fähigkeit, die hier geübt wird
        principle: P4         # belegtes Prinzip dahinter
        tip: Eine Regel für das echte Gespräch
        options:              # drei bis vier Antworten
          - id: a1
            effect: strong    # strong, ok, weak oder break
            text: Was du sagst
            reply: Wie die Figur reagiert
            why: Warum das so wirkt
            next: b           # oder end: user / end: persona
```

`validate.py` prüft alle Regeln. Danach `npm run seed`.

Eins prüft `validate.py` nicht: Ein Schritt muss zu **jeder** Antwort passen, die
zu ihm führt. Kommt der Hund nur nach a1 vor, darf b nicht nach dem Hund fragen.
Was alle Wege brauchen, gehört in `scene` oder in jede `reply` davor.

## Kennzeichnung von Annahmen

Alles, was nicht aus einer Quelle stammt, sondern aus einer Annahme über den
Markt oder die Zielgruppe, trägt das Feld:

```yaml
assumption: true
assumption_note: worauf die Annahme beruht und was sie widerlegen würde
```

Diese Einträge sind nicht belegt. Neue sind vom Nutzer zu prüfen. Die acht
bestehenden Figuren hat er am 25.12.2026 freigegeben (E87).

## Bearbeitung

Inhalte dürfen direkt bearbeitet werden. Zwei Regeln:

1. **IDs nie ändern.** Sie werden referenziert.
2. **Ein Prinzip ohne `source_ids` ist keins.** Wenn eine Empfehlung keine
   Quelle hat, gehört sie nicht in `principles.yaml`, sondern als Annahme in
   die Datei, wo sie gebraucht wird.
