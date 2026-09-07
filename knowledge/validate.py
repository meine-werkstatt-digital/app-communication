#!/usr/bin/env python3
"""Prueft die Wissensbasis auf Konsistenz.

Aufruf:  python3 knowledge/validate.py
Braucht: PyYAML

Geprueft wird, ob alle Querverweise aufloesbar sind und ob die Regeln aus
docs/01-entscheidungen.md eingehalten werden.
"""
import sys
from pathlib import Path

import yaml

HERE = Path(__file__).parent


def load(name):
    return yaml.safe_load((HERE / name).read_text(encoding="utf-8"))


def main():
    sources = load("sources.yaml")
    principles = load("principles.yaml")
    skills = load("skills.yaml")
    personas = load("personas.yaml")
    scenarios = load("scenarios.yaml")["scenarios"]
    criteria = load("evaluation-criteria.yaml")
    missions = load("missions.yaml")

    source_ids = {s["id"] for s in sources}
    principle_ids = {p["id"] for p in principles}
    skill_ids = {s["id"] for s in skills}
    persona_ids = {p["id"] for p in personas}

    errors = []

    def check(items, field, valid, label, allowed_missing=()):
        for item in items:
            for ref in item.get(field, []) or []:
                if ref not in valid and ref not in allowed_missing:
                    errors.append(f"{label}: {item['id']} verweist auf unbekanntes {field}: {ref}")

    check(principles, "source_ids", source_ids, "principles")
    check(skills, "depends_on", skill_ids, "skills")
    check(skills, "principle_ids", principle_ids, "skills")
    check(personas, "trains_skills", skill_ids, "personas")
    check(scenarios, "target_skills", skill_ids, "scenarios")
    check(scenarios, "persona_ids", persona_ids, "scenarios")
    check(missions, "skill_ids", skill_ids, "missions")

    for c in criteria:
        if c["skill_id"] not in skill_ids:
            errors.append(f"criteria: {c['id']} verweist auf unbekannten Skill: {c['skill_id']}")
        if c["principle_id"] not in principle_ids:
            errors.append(f"criteria: {c['id']} verweist auf unbekanntes Prinzip: {c['principle_id']}")

    # Regeln aus dem Entscheidungslog
    for p in principles:
        if not p.get("is_myth") and not p.get("source_ids"):
            errors.append(f"principles: {p['id']} ist kein Mythos, hat aber keine Quelle")

    for s in scenarios:
        n = len(s["target_skills"])
        if not 1 <= n <= 3:
            errors.append(f"scenarios: {s['id']} hat {n} Zielskills, erlaubt sind 1 bis 3 (E6)")

    for m in missions:
        if "[Ausloeser" not in m["template"] and "[Ausloeser]" not in m["template"]:
            errors.append(f"missions: {m['id']} hat keinen Ausloeser im Template (P7)")
        if not m.get("prediction_prompts"):
            errors.append(f"missions: {m['id']} hat keine Vorhersagefrage (E13)")

    # Zusammenfassung
    print(f"Quellen:      {len(sources)}")
    print(f"Prinzipien:   {len(principles)}  (davon Mythen: {sum(1 for p in principles if p.get('is_myth'))})")
    print(f"Skills:       {len(skills)}  (im MVP bewertet: {sum(1 for s in skills if s.get('mvp_scored'))})")
    print(f"Personas:     {len(personas)}  (als Annahme markiert: {sum(1 for p in personas if p.get('assumption'))})")
    print(f"Szenarien:    {len(scenarios)}  (neutral: {sum(1 for s in scenarios if not s['has_business_goal'])}, "
          f"nicht gewinnbar: {sum(1 for s in scenarios if not s['is_winnable'])})")
    print(f"Kriterien:    {len(criteria)}  (maschinell: {sum(1 for c in criteria if c['measurable'] == 'machine')})")
    print(f"Missionen:    {len(missions)}")

    if errors:
        print("\nFEHLER:")
        for e in errors:
            print(" ", e)
        return 1
    print("\nAlle Querverweise aufloesbar, alle Regeln eingehalten.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
