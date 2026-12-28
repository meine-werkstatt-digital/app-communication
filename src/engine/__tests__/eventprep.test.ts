import { loadKnowledge } from "@/knowledge/load";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { daysUntil, describeTiming, planEvent,
  isDatingMission, readAudience, type ScenarioLike } from "@/lib/eventprep";

const sc = (id: string, targetSkills: string[], difficulty: number): ScenarioLike => ({
  id,
  title: id,
  targetSkills,
  difficulty,
  isWinnable: true,
});

const SCENARIOS = [
  sc("kaffee", ["M1", "M2"], 1),
  sc("messestand", ["M2", "B1"], 3),
  sc("positionierung", ["B3", "M2"], 4),
  sc("folgetermin", ["B4", "M7"], 3),
  sc("dating", ["D1"], 2),
];

const MISSIONS = [
  { id: "m1", level: 1, title: "grüßen", skillIds: ["Z1"] },
  { id: "m6", level: 6, title: "drei Personen", skillIds: ["Z1", "M1", "M7"] },
  { id: "m7", level: 7, title: "Business Transition", skillIds: ["B1", "B2"] },
  { id: "m8", level: 8, title: "nächster Schritt", skillIds: ["B4", "M7"] },
];

describe("planEvent", () => {
  it("wählt für einen Unternehmertag die Business-Fähigkeiten", () => {
    const plan = planEvent({ type: "unternehmertag", scenarios: SCENARIOS, missionTemplates: MISSIONS });
    expect(plan.focusSkills).toContain("B3");
    expect(plan.trainings.map((t) => t.id)).not.toContain("dating");
  });

  it("plant mit einem unbekannten Typ wie für den Standard, statt abzustürzen", () => {
    // So ein Wert käme nur aus einem veränderten Formular. Vor E91 brach damit die
    // Seite ab, auf der auch der Knopf zum Löschen der Veranstaltung steht.
    const standard = planEvent({ type: "unternehmertag", scenarios: SCENARIOS, missionTemplates: MISSIONS });
    for (const type of ["gibt-es-nicht", "", "__proto__", "constructor"]) {
      expect(planEvent({ type, scenarios: SCENARIOS, missionTemplates: MISSIONS }), type).toEqual(standard);
    }
  });

  it("liefert höchstens drei Trainings, leicht nach schwer", () => {
    const plan = planEvent({ type: "unternehmertag", scenarios: SCENARIOS, missionTemplates: MISSIONS });
    expect(plan.trainings.length).toBeLessThanOrEqual(3);
    const diffs = plan.trainings.map((t) => t.difficulty);
    expect(diffs).toEqual([...diffs].sort((a, b) => a - b));
  });

  it("füllt auf drei auf, auch wenn schon weniger alle Schwerpunkte abdecken", () => {
    const s = (id: string, targetSkills: string[]) => ({ id, title: id, targetSkills, difficulty: 2, isWinnable: true });
    const plan = planEvent({
      type: "messe",
      scenarios: [s("alles", ["M1", "B1", "B2", "B4"]), s("stand", ["B1", "B2"]), s("doppelt", ["B2", "B1"]), s("fremd", ["X"])],
      missionTemplates: [],
    });
    expect(plan.trainings.map((t) => t.id)).toEqual(["alles", "stand"]);
  });

  it("nimmt vor einer Messe das Gespräch am Messestand mit", () => {
    const scenarios = loadKnowledge()
      .scenarios.filter((s) => s.world === "networking_business")
      .map((s) => ({ ...s, targetSkills: s.target_skills, isWinnable: s.is_winnable }));
    for (const [type, id] of [["messe", "sc_messestand_besucher"], ["bni", "sc_bni_einzelgespraech"]] as const) {
      const ids = planEvent({ type, scenarios, missionTemplates: [] }).trainings.map((t) => t.id);
      expect(ids).toContain(id);
      expect(ids).toHaveLength(3);
    }
  });

  it("liefert höchstens zwei Missionen und nimmt die anspruchsvolleren", () => {
    const plan = planEvent({ type: "unternehmertag", scenarios: SCENARIOS, missionTemplates: MISSIONS });
    expect(plan.missions).toHaveLength(2);
    expect(plan.missions.map((m) => m.level)).toEqual([7, 8]);
  });

  it("setzt bei einer Abendveranstaltung andere Schwerpunkte als bei BNI", () => {
    const abend = planEvent({ type: "abendveranstaltung", scenarios: SCENARIOS, missionTemplates: MISSIONS });
    const bni = planEvent({ type: "bni", scenarios: SCENARIOS, missionTemplates: MISSIONS });
    expect(abend.focusSkills).not.toEqual(bni.focusSkills);
    expect(abend.focusSkills).toContain("M7");
    expect(bni.focusSkills).toContain("B3");
  });

  it("gibt jeder Erinnerung eine Prinzip-Referenz", () => {
    const plan = planEvent({ type: "messe", scenarios: SCENARIOS, missionTemplates: MISSIONS });
    expect(plan.reminders.length).toBeGreaterThan(3);
    for (const r of plan.reminders) expect(r.principleId).toMatch(/^P\d+$/);
  });

  it("lässt die Discovery-Erinnerung bei einer Abendveranstaltung weg", () => {
    const plan = planEvent({ type: "abendveranstaltung", scenarios: SCENARIOS, missionTemplates: MISSIONS });
    expect(plan.reminders.map((r) => r.principleId)).not.toContain("P18");
  });

  it("kommt mit einer leeren Szenarienliste zurecht", () => {
    const plan = planEvent({ type: "messe", scenarios: [], missionTemplates: [] });
    expect(plan.trainings).toEqual([]);
    expect(plan.missions).toEqual([]);
  });
});

describe("daysUntil und describeTiming", () => {
  const now = new Date("2026-09-07T12:00:00Z");

  it("zählt Tage unabhängig von der Uhrzeit", () => {
    expect(daysUntil(new Date("2026-09-07T21:00:00Z"), now)).toBe(0);
    // In Berlin ist es dann schon der 8. September, 1 Uhr.
    expect(daysUntil(new Date("2026-09-07T23:00:00Z"), now)).toBe(1);
    expect(daysUntil(new Date("2026-09-01T12:00:00Z"), now)).toBe(-6);
  });

  it("formuliert den Abstand passend", () => {
    expect(describeTiming(0)).toContain("Heute");
    expect(describeTiming(1)).toContain("Morgen");
    expect(describeTiming(5)).toContain("verteilt");
    expect(describeTiming(30)).toContain("früh");
    expect(describeTiming(-1)).toContain("zurück");
  });
});

describe("Freitext zum Teilnehmerkreis", () => {
  const plan = (audience?: string) =>
    planEvent({ type: "unternehmertag", scenarios: SCENARIOS, missionTemplates: MISSIONS, audience });

  it("ändert ohne Text und ohne Treffer nichts", () => {
    expect(plan("")).toEqual(plan());
    expect(plan("Sommerfest mit Grill")).toEqual(plan());
  });

  it("zieht passende Fähigkeiten nach vorn und sagt, was erkannt wurde", () => {
    const p = plan("Inhaber aus dem Handwerk");
    expect(p.recognized).toEqual(["Entscheider", "Handwerksbetriebe"]);
    expect(p.focusSkills.slice(0, 2)).toEqual(["B3", "B5"]);
    expect(p.trainings.map((t) => t.id)).toContain("positionierung");
  });

  it("hält Aufbau nicht für ein Bauunternehmen", () => {
    expect(readAudience("Aufbau und Abbau").labels).toEqual([]);
  });
});

describe("Missionen in der Vorbereitung", () => {
  it("nimmt die passendsten, nicht immer die zwei höchsten Stufen", () => {
    const { missions } = loadKnowledge();
    const plan = planEvent({
      type: "messe",
      scenarios: [],
      missionTemplates: missions.map((m) => ({ ...m, skillIds: m.skill_ids })),
      audience: "Dachdecker, ich kenne dort niemanden",
    });
    expect(plan.missions.map((m) => m.id)).toEqual(["mi_l3_gespraech_beginnen", "mi_l7_business_transition"]);
  });

  it("nimmt keine Aufgabe aus der Dating-Welt, auch bei gleicher Fähigkeit", () => {
    const plan = planEvent({
      type: "messe",
      audience: "Handwerk",
      scenarios: [],
      missionTemplates: [
        { id: "mi_l8b_nein_annehmen", level: 8, title: "Business", skillIds: ["W2"] },
        { id: "mi_ds_l7b_nein_annehmen", level: 7, title: "Dating", skillIds: ["W2"] },
      ],
    });
    expect(plan.missions.map((m) => m.title)).toEqual(["Business"]);
  });

  it("erkennt jede Dating-Mission der Wissensbasis an ihrer Kennung", () => {
    const yaml = readFileSync("knowledge/missions.yaml", "utf8");
    const [business = "", dating = ""] = yaml.split("# Welt dating_social");
    const ids = (text: string) => [...text.matchAll(/^- id: (\S+)/gm)].map((m) => m[1] ?? "");
    expect(ids(dating).length).toBeGreaterThan(0);
    expect(ids(dating).every(isDatingMission)).toBe(true);
    expect(ids(business).some(isDatingMission)).toBe(false);
  });

  it("hält unbekannte Leute nicht für Bekannte", () => {
    expect(readAudience("Lauter unbekannte Leute").labels).toEqual(["Du kennst dort niemanden"]);
    expect(readAudience("Viele Bekannte von früher").labels).toEqual(["Bekannte Kontakte"]);
  });
});
