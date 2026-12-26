#!/usr/bin/env python3
"""Prueft die Wissensbasis auf Konsistenz.

Aufruf:  python3 knowledge/validate.py
Braucht: PyYAML

Geprueft wird, ob alle Querverweise aufloesbar sind und ob die Regeln aus
docs/01-entscheidungen.md eingehalten werden.
"""
import re
import sys
from pathlib import Path

import yaml

HERE = Path(__file__).parent


def load(name):
    return yaml.safe_load((HERE / name).read_text(encoding="utf-8"))


EFFECTS = {"strong", "ok", "weak", "break"}
OPTION_FIELDS = {"id", "effect", "text", "reply", "why", "next", "end"}
STEP_FIELDS = {"scene", "line", "skill", "principle", "tip", "options"}


def check_dialog(name, steps, scenario, skill_ids, scored, principle_ids):
    """Ein vorbereitetes Gespräch (E89). Gibt die Verstöße als Liste zurück."""
    errors = []

    def error(text):
        errors.append(f"dialoge: {name} {text}")

    option_ids = [o["id"] for s in steps.values() for o in s["options"]]
    if len(option_ids) != len(set(option_ids)):
        error("hat doppelte Kennungen von Antworten")

    ends = set()
    for key, step in steps.items():
        where = f"Schritt {key}"
        options = step["options"]
        if set(step) - STEP_FIELDS or not {"skill", "principle", "tip"} <= set(step):
            error(f"{where}: Felder fehlen oder sind unbekannt")
            continue
        if step["skill"] not in skill_ids:
            error(f"{where} verweist auf unbekannten Skill: {step['skill']}")
        if step["principle"] not in principle_ids:
            error(f"{where} verweist auf unbekanntes oder widerlegtes Prinzip: {step['principle']}")
        if not 3 <= len(options) <= 4:
            error(f"{where} hat {len(options)} Antworten, erlaubt sind 3 oder 4")
        if [o.get("effect") for o in options].count("strong") != 1:
            error(f"{where} braucht genau eine starke Antwort")
        texts = [step["tip"], step.get("scene", ""), step.get("line", "")]
        for o in options:
            if set(o) - OPTION_FIELDS or not {"id", "effect", "text", "reply", "why"} <= set(o):
                error(f"{where}: Antwort {o.get('id')} hat fehlende oder unbekannte Felder")
                continue
            if o["effect"] not in EFFECTS:
                error(f"{o['id']} hat eine unbekannte Wirkung: {o['effect']}")
            if ("next" in o) == ("end" in o):
                error(f"{o['id']} braucht entweder next oder end")
            if "next" in o and o["next"] not in steps:
                error(f"{o['id']} führt zu unbekanntem Schritt: {o['next']}")
            if "end" in o:
                ends.add(o["end"])
            texts += [o["text"], o["reply"], o["why"]]
        for text in texts:
            if re.search(r"[\u2013\u2014]| - |--", text):
                error(f"{where} enthält einen Gedankenstrich: {text[:40]}")
            if re.search(r"€|\bEuro\b", text):
                error(f"{where} nennt einen Geldbetrag: {text[:40]}")
            if text.count("\u201e") != text.count("\u201c"):
                error(f"{where} hat ungleiche Anführungszeichen: {text[:40]}")

    # Nur vorwärts, sonst dreht sich ein Gespräch im Kreis.
    order = list(steps)
    reached = {order[0]}
    for i, key in enumerate(order):
        for o in steps[key]["options"]:
            if o.get("next") in steps:
                if order.index(o["next"]) <= i:
                    error(f"{o['id']} führt zurück")
                reached.add(o["next"])
    for key in set(order) - reached:
        error(f"Schritt {key} ist nicht erreichbar")
    if ends != {"user", "persona"}:
        error("muss auf beide Arten enden können, durch dich und durch die Figur")

    used = {s["skill"] for s in steps.values()}
    if len(used) > 3:
        error(f"trainiert {len(used)} Fähigkeiten, erlaubt sind höchstens 3 (E6)")
    missing = (set(scenario["target_skills"]) & scored) - used
    if missing:
        error(f"übt nicht, was das Szenario bewertet: {', '.join(sorted(missing))}")
    return errors


def main():
    sources = load("sources.yaml")
    principles = load("principles.yaml")
    skills = load("skills.yaml")
    personas = load("personas.yaml")
    scenarios = []
    worlds = {}
    for path in sorted(HERE.glob("scenarios*.yaml")):
        data = load(path.name)
        world = data["world"]
        for s in data["scenarios"]:
            s["world"] = world
            scenarios.append(s)
        worlds[world] = len([s for s in data["scenarios"]])
    criteria = load("evaluation-criteria.yaml")
    missions = load("missions.yaml")
    warmups = load("warmups.yaml")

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
    check(warmups, "skill_ids", skill_ids, "warmups")

    for c in criteria:
        if c["skill_id"] not in skill_ids:
            errors.append(f"criteria: {c['id']} verweist auf unbekannten Skill: {c['skill_id']}")
        if c["principle_id"] not in principle_ids:
            errors.append(f"criteria: {c['id']} verweist auf unbekanntes Prinzip: {c['principle_id']}")

    # Bewertet wird nur, wofür es ein Kriterium gibt (E73)
    scored = {s["id"] for s in skills if s.get("mvp_scored")}
    for sid in sorted(scored - {c["skill_id"] for c in criteria}):
        errors.append(f"skills: {sid} wird bewertet, hat aber kein Kriterium (E73)")
    for s in scenarios:
        if not scored & set(s["target_skills"]):
            errors.append(f"scenarios: {s['id']} hat keine Fähigkeit, die bewertet wird (E73)")

    seen = set()
    for s in scenarios:
        if s["id"] in seen:
            errors.append(f"scenarios: doppelte ID {s['id']}")
        seen.add(s["id"])

    # Regeln aus dem Entscheidungslog
    for p in principles:
        if not p.get("is_myth") and not p.get("source_ids"):
            errors.append(f"principles: {p['id']} ist kein Mythos, hat aber keine Quelle")

    for s in scenarios:
        n = len(s["target_skills"])
        if not 1 <= n <= 3:
            errors.append(f"scenarios: {s['id']} hat {n} Zielskills, erlaubt sind 1 bis 3 (E6)")

    for w in warmups:
        if w["principle_id"] not in principle_ids:
            errors.append(f"warmups: {w['id']} verweist auf unbekanntes Prinzip: {w['principle_id']}")
        if w["duration_seconds"] > 120:
            errors.append(f"warmups: {w['id']} dauert laenger als zwei Minuten")

    for m in missions:
        if "[Auslöser" not in m["template"]:
            errors.append(f"missions: {m['id']} hat keinen Auslöser im Template (P7)")
        if not m.get("prediction_prompts"):
            errors.append(f"missions: {m['id']} hat keine Vorhersagefrage (E13)")
        endings = ["in Prozent?" if q.endswith("in Prozent?") else "1 bis 10?" if q.endswith("1 bis 10?") else None
                   for q in m.get("prediction_prompts", [])]
        if None in endings or len(set(endings)) != len(endings):
            errors.append(f"missions: {m['id']} hat eine Vorhersagefrage ohne eigenes Feld im Formular (E72)")

    # Ohne Tonbeispiel klingen die Figuren alle gleich (E88)
    for p in personas:
        if p.get("assumption") and len(p.get("typical_lines") or []) < 2:
            errors.append(f"personas: {p['id']} hat weniger als zwei typische Sätze (E88)")

    # Vorbereitete Gespräche: eines je Szenario und Figur (E89)
    by_scenario = {s["id"]: s for s in scenarios}
    real_principles = {p["id"] for p in principles if not p.get("is_myth")}
    pairs, step_count, longest = set(), 0, 0
    for path in sorted((HERE / "dialoge").glob("*.yaml")):
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
        scenario = by_scenario.get(data["scenario"])
        if path.stem != data["scenario"] or not scenario:
            errors.append(f"dialoge: {path.name} passt zu keinem Szenario")
            continue
        for d in data["dialogs"]:
            pair = (data["scenario"], d["persona"])
            if pair in pairs or d["persona"] not in scenario["persona_ids"]:
                errors.append(f"dialoge: {path.name} hat eine doppelte oder falsche Figur: {d['persona']}")
                continue
            pairs.add(pair)
            errors += check_dialog(f"{pair[0]} mit {pair[1]}", d["steps"], scenario, skill_ids, scored, real_principles)
            for step in d["steps"].values():
                step_count += 1
                best = max(step["options"], key=lambda o: len(o["text"]))
                longest += best["effect"] == "strong"
    for s in scenarios:
        for persona in s["persona_ids"]:
            if (s["id"], persona) not in pairs:
                errors.append(f"dialoge: {s['id']} mit {persona} fehlt")
    # Sonst erkennt man die beste Antwort an ihrer Länge statt am Inhalt.
    share = longest / max(step_count, 1)
    if share > 0.45:
        errors.append(f"dialoge: in {share:.0%} der Schritte ist die beste Antwort die längste, erlaubt sind 45 Prozent")

    # Zusammenfassung
    print(f"Quellen:      {len(sources)}")
    print(f"Prinzipien:   {len(principles)}  (davon Mythen: {sum(1 for p in principles if p.get('is_myth'))})")
    print(f"Skills:       {len(skills)}  (im MVP bewertet: {sum(1 for s in skills if s.get('mvp_scored'))})")
    print(f"Personas:     {len(personas)}  (als Annahme markiert: {sum(1 for p in personas if p.get('assumption'))})")
    print(f"Szenarien:    {len(scenarios)}  (nicht gewinnbar: "
          f"{sum(1 for s in scenarios if not s['is_winnable'])})")
    for world, count in sorted(worlds.items()):
        print(f"  {world}: {count}")
    print(f"Kriterien:    {len(criteria)}  (maschinell: {sum(1 for c in criteria if c['measurable'] == 'machine')})")
    print(f"Missionen:    {len(missions)}")
    print(f"Warmups:      {len(warmups)}")

    print(f"Dialoge:      {len(pairs)}  (Schritte: {step_count}, beste Antwort am längsten: {share:.0%})")

    if errors:
        print("\nFEHLER:")
        for e in errors:
            print(" ", e)
        return 1
    print("\nAlle Querverweise auflösbar, alle Regeln eingehalten.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
