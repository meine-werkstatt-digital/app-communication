# Communication Skills Training App

Ein persönliches Trainingssystem für praktische Kommunikationsfähigkeiten.
Kein Wissensvermittler, keine Quiz-App: ein Übungssystem mit Simulation,
präzisem Feedback und Aufgaben in der echten Welt.

## Aktueller Stand

**Phase 4 abgeschlossen: Wissensbasis für Networking und Business steht.**
Es existiert noch kein Anwendungscode. Das ist Absicht.

Nächster Schritt ist der MVP, siehe `docs/09-mvp.md`.

Prüfen der Wissensbasis: `python3 knowledge/validate.py`

| Phase | Status |
|---|---|
| 1. Produktverständnis und Research-Plan | fertig |
| 2. Research, Literature Map, Evidence Map | fertig |
| 3. Kompetenzmodell final | fertig, v2 |
| 4. Knowledge Base Networking und Business | fertig |
| 5. MVP-Implementierung | offen |

## Dokumente

| Datei | Inhalt |
|---|---|
| `docs/00-produktvision.md` | Was das Produkt ist und was nicht |
| `docs/01-entscheidungen.md` | Entscheidungslog: was, warum, welche Alternative |
| `docs/02-research-plan.md` | Vorgehen und Abbruchkriterien der Recherche |
| `docs/03-literature-map.md` | Quellen mit Evidenzstufe und Relevanz |
| `docs/04-evidence-map.md` | Was gilt als belegt, plus Mythenliste |
| `docs/05-kompetenzmodell.md` | Skill Tree mit Abhängigkeiten |
| `docs/06-trainingsmethodik.md` | Lernpsychologie, auf dieses Produkt angewandt |
| `docs/07-architektur.md` | Technische Hypothese (noch nicht entschieden) |
| `docs/08-datenmodell.md` | Schema-Entwurf (noch nicht entschieden) |
| `docs/09-mvp.md` | Kleinste sinnvolle erste Version |
| `docs/10-roadmap.md` | Was nach dem MVP kommt |
| `docs/11-nutzerprofil.md` | Ziele, Kontext und Geschäftsprofil des Nutzers |

## Wissensbasis

Die kuratierten Inhalte liegen als bearbeitbare YAML-Dateien in `knowledge/`.
Siehe `knowledge/README.md`. Nach jeder Änderung:

```
python3 knowledge/validate.py
```

Prüft alle Querverweise und die Regeln aus dem Entscheidungslog.

## Grundregeln des Projekts

1. **Ehrlichkeit vor Hilfsbereitschaft.** Wenn eine Empfehlung nicht belegt ist,
   steht das dran. Kommunikationsmythen werden aktiv gekennzeichnet, nicht wiederholt.
2. **Simplicity first.** Funktionierende Software vor perfekter Architektur.
   Monolith vor Microservices. Wenige Abhängigkeiten.
3. **Der Erfolgsmaßstab ist nicht die App.** Er ist die Anzahl realer Gespräche,
   die der Nutzer tatsächlich führt.
4. **Respekt ist keine Zusatzfunktion.** Kein manipulatives Training. Grenzen erkennen
   und annehmen ist ein eigener trainierter Skill, kein Disclaimer.

## Sprachregelung

Doku und App-Oberfläche auf Deutsch, weil das Training für deutschsprachige
Events und Situationen gedacht ist. Code, Datenbankfelder und technische
Bezeichner auf Englisch. Die Wissensbasis stützt sich auf englischsprachige
Forschung, siehe `docs/03-literature-map.md`.
