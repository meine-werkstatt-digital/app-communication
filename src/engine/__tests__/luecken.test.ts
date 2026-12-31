/**
 * Stellen, an denen ein eingebauter Fehler von keinem anderen Test bemerkt wurde (E95).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEvent, createMission, createReflection, resolveMission, startReplay } from "@/lib/actions";
import { describe as describeSummary, describeRejection, isApproach, summarise, type CalibrationRow } from "@/lib/calibration";
import { dailyPlan } from "@/lib/daily";
import { describeTiming, planEvent } from "@/lib/eventprep";
import { pruefeFrage } from "@/lib/frage";
import { anfragenHeute } from "@/lib/kontingent";
import { confidenceLabel } from "@/lib/labels";
import { upcomingEvents } from "@/lib/lesen";
import { describeBasis } from "@/lib/progress";
import { recommend } from "@/lib/recommend";
import { stelleRueckfrage } from "@/lib/rueckfrage";
import { ladeGespraech, speichereWeg } from "@/lib/training";
import { tag } from "@/lib/zeit";
import { auswertung, passtZu, verlauf } from "../dialog";
import { fakeProvider } from "../providers/fake";
import { beitrag, formular, gespraech, mitInhalt, STEPS, testdatenbank, type Testdatenbank } from "./testdatenbank";

let t: Testdatenbank;
const { anKi } = vi.hoisted(() => ({ anKi: vi.fn<(anfrage: { prompt: string }) => void>() }));
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => ({ env: { DB: t.d1 } }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (ziel: string) => {
    throw new Error(`weiter:${ziel}`);
  },
}));
vi.mock("../providers/fake", async (original) => {
  const echt = await original<{ fakeProvider: typeof fakeProvider }>();
  return {
    ...echt,
    fakeProvider: () => {
      const anbieter = echt.fakeProvider();
      return {
        ...anbieter,
        ask: (anfrage: Parameters<typeof anbieter.ask>[0]) => {
          anKi(anfrage);
          return anbieter.ask(anfrage);
        },
      };
    },
  };
});

beforeEach(() => {
  t = testdatenbank();
  mitInhalt(t);
  vi.stubEnv("AI_PROVIDER", "fake");
  anKi.mockClear();
});

describe("Formulare", () => {
  it("speichern jedes ausgefüllte Feld, ein leeres als leer", async () => {
    const felder = { situation: "Am Stand", personRole: "Inhaber", whatWorked: "Zuhören", whatWasHard: "Einstieg", outcome: "Karte" };
    await createReflection(formular({ ...felder, vorgang: "v1", ownFeeling: "" }));
    expect(t.all("select situation, person_role, what_worked, what_was_hard, outcome, own_feeling from reflections")).toEqual([
      { situation: "Am Stand", person_role: "Inhaber", what_worked: "Zuhören", what_was_hard: "Einstieg", outcome: "Karte", own_feeling: null },
    ]);

    await createMission(formular({ vorgang: "v2", trigger: "ankomme", location: "Messe", action: "grüße ich" }));
    const missionId = String(t.all("select id from missions")[0]?.id);
    await resolveMission(formular({ missionId, status: "done", actualOutcome: "Nettes Gespräch" }));
    expect(t.all("select actual_outcome from mission_calibrations")).toEqual([{ actual_outcome: "Nettes Gespräch" }]);
  });

  it("nehmen eine Veranstaltung von heute an und zeigen sie, samt Ziel und Teilnehmerkreis", async () => {
    await createEvent(
      formular({ vorgang: "v1", title: "Messe", eventDate: tag(new Date()), type: "messe", goal: "Zwei Gespräche", audience: "Dachdecker" }),
    );
    expect(await upcomingEvents()).toMatchObject([{ title: "Messe", goal: "Zwei Gespräche", audience: "Dachdecker" }]);
  });

  it("verlangen jedes Pflichtfeld einzeln", async () => {
    await expect(createReflection(formular({ situation: "Am Stand", personRole: " " }))).rejects.toThrow("Pflicht");
    await expect(createEvent(formular({ title: " ", eventDate: tag(new Date()) }))).rejects.toThrow("Pflicht");
    await expect(createMission(formular({ trigger: "ankomme", location: "", action: "grüße ich" }))).rejects.toThrow();
  });

  it("lassen „die Frau Interesse gezeigt hat“ im Text zu, im Rollenfeld nicht", async () => {
    const satz = "dass die Frau Interesse zeigte";
    await createReflection(formular({ vorgang: "v1", situation: satz, personRole: "Inhaberin" }));
    expect(t.zahl("reflections")).toBe(1);
    await expect(createReflection(formular({ vorgang: "v2", situation: "Am Stand", personRole: satz }))).rejects.toThrow();
    expect(pruefeFrage(`Woran merke ich, ${satz}?`).ok).toBe(true);
  });

  it("nehmen eine Rückfrage mit genau 300 Zeichen an", () => {
    expect(pruefeFrage("x".repeat(300)).ok).toBe(true);
  });
});

describe("Gespräch", () => {
  const stand = (weg: string[]) =>
    verlauf(STEPS, weg).map((b) => ({ speaker: b.speaker, content: b.content, optionId: b.optionId ?? null }));

  it("passt nicht mehr, sobald ein einziger Beitrag anders ist", () => {
    const turns = stand(["a1", "b1"]);
    expect(passtZu(STEPS, turns)).toBe(true);
    expect(passtZu(STEPS, turns.map((b, i) => (i === 0 ? { ...b, speaker: "scene" } : b)))).toBe(false);
  });

  it("belegt bei gleich schwachen Antworten mit der letzten", () => {
    const steps = { ...STEPS, b: { ...STEPS.b!, skill: "M1" } };
    expect(auswertung(steps, ["a1", "b1"], new Set(["M1"]))[0]?.quote).toBe("Text b1");
  });

  it("aus der Zeit der freien Gespräche bleibt, wie es ist", async () => {
    gespraech(t, "ses_alt", Date.now());
    beitrag(t, "ses_alt", 0, "user", Date.now());
    expect(await ladeGespraech("ses_alt")).toMatchObject({ alt: true, steps: null, persona: { name: "Figur" } });
    expect(await speichereWeg("ses_alt", ["a1"])).toMatchObject({ ok: false, status: 409 });
    expect(t.zahl("session_turns")).toBe(1);
  });

  it("mischt keinen längeren, anderen Weg in den gespeicherten", async () => {
    gespraech(t, "ses_1", Date.now());
    await speichereWeg("ses_1", ["a1"]);
    const vorher = t.zahl("session_turns");
    expect(await speichereWeg("ses_1", ["a2", "b1"])).toMatchObject({ ok: false, status: 412 });
    expect(t.zahl("session_turns")).toBe(vorher);
  });

  it("verwirft bei einer Stelle, die es nicht gibt, nichts", async () => {
    gespraech(t, "ses_1", Date.now());
    await speichereWeg("ses_1", ["a2", "b1"]);
    const vorher = t.zahl("session_turns");
    await expect(startReplay(formular({ sessionId: "ses_1", fromTurn: "99" }))).rejects.toThrow();
    expect([t.zahl("session_turns"), t.zahl("evaluations")]).toEqual([vorher, 1]);
  });

  it("gibt der KI Figur und gewählte Antwort mit und zählt die Anfrage", async () => {
    gespraech(t, "ses_1", Date.now());
    t.run("update personas set name = 'Meisterin'");
    await stelleRueckfrage("ses_1", ["a2"], true, "Warum?");
    const prompt = anKi.mock.calls[0]?.[0].prompt ?? "";
    for (const teil of ["Meisterin", "Kurz", 'gewählt: "Text a2"', "Warum?"]) expect(prompt).toContain(teil);
    expect(await anfragenHeute()).toBe(1);
  });
});

describe("Vorschlag", () => {
  const sc = (id: string, targetSkills: string[], difficulty: number) => ({ id, title: id, targetSkills, difficulty, hasBusinessGoal: true });
  const war = (scenarioId: string, targetSkillIds: string[], tage: number) => ({
    scenarioId,
    targetSkillIds,
    startedAt: new Date(Date.now() - tage * 86400000),
  });
  const wert = (estimate: number) => [{ skillId: "M1", dataPoints: 2, estimate, updatedAt: new Date() }];
  const ohne = { progress: [], openMissionSkillIds: [], recentSessions: [] };

  it("nennt die Fähigkeit der offenen Mission", () => {
    expect(recommend({ ...ohne, scenarios: [sc("a", ["M1", "M2"], 1)], openMissionSkillIds: ["M2"] })?.skillId).toBe("M2");
  });

  it("gilt ab zwei Gesprächen unter 6 als auffällig, bei genau 6 nicht", () => {
    const scenarios = [sc("neu", ["B1"], 1), sc("schwach", ["M1"], 2)];
    expect(recommend({ ...ohne, scenarios, progress: wert(5.9) })?.scenario.id).toBe("schwach");
    expect(recommend({ ...ohne, scenarios, progress: wert(6) })?.scenario.id).toBe("neu");
  });

  it("geht nach dem Abstand vor der Stufe und wiederholt das letzte Szenario nie", () => {
    const scenarios = [sc("leicht", ["M1"], 1), sc("mittel", ["M2"], 2), sc("schwer", ["M3"], 5)];
    const recentSessions = [war("leicht", ["M9"], 0), war("mittel", ["M2"], 3), war("schwer", ["M3"], 20)];
    expect(recommend({ ...ohne, scenarios, recentSessions })?.scenario.id).toBe("schwer");
  });
});

describe("Vorbereitung auf eine Veranstaltung", () => {
  it("nimmt zuerst Übungen, die etwas Neues abdecken, auch wenn andere leichter sind", () => {
    const sz = (id: string, targetSkills: string[], difficulty: number) => ({ id, title: id, targetSkills, difficulty, isWinnable: true });
    const fokus = planEvent({ type: "unternehmertag", scenarios: [], missionTemplates: [] }).focusSkills;
    const [f1 = "", f2 = "", f3 = "", f4 = ""] = fokus;
    const plan = planEvent({
      type: "unternehmertag",
      missionTemplates: [],
      scenarios: [sz("eins", [f1, f2], 1), sz("doppelt", [f2, f1, "X"], 2), sz("neu", [f3], 4), sz("auch_neu", [f4], 5)],
    });
    expect(plan.trainings.map((s) => s.id)).toEqual(["eins", "neu", "auch_neu"]);
  });

  it("rechnet eine Woche noch zu „alle Trainings“", () => {
    expect(describeTiming(7)).toContain("alle Trainings");
    expect(describeTiming(8)).toContain("pro Woche");
  });
});

describe("Texte zum Stand", () => {
  const zeile = (erwartet: number | null, erlebt: number | null, befuerchtung: boolean | null): CalibrationRow => ({
    predictedRejectionPct: 50,
    predictedDiscomfort: erwartet,
    actualDiscomfort: erlebt,
    predictedFear: befuerchtung === null ? null : "Sie geht weg",
    fearMaterialized: befuerchtung,
    resolvedAt: new Date(),
  });
  const mal = (n: number, z: CalibrationRow) => Array.from({ length: n }, () => z);

  it("nennt bis sieben Missionen die schwache Basis, ab acht nicht mehr", () => {
    const [sieben, acht] = [summarise(mal(7, zeile(5, 5, false))), summarise(mal(8, zeile(5, 5, false)))];
    expect([sieben.confidence, acht.confidence]).toEqual(["low", "medium"]);
    expect(describeRejection(sieben)).toContain("wenig belastbar");
    expect(describeRejection(acht)).not.toContain("wenig belastbar");
  });

  it("nennt einen halben Punkt Unterschied noch keinen", () => {
    for (const [p, a] of [[5.5, 5], [5, 5.5]] as const) {
      expect(describeSummary(summarise(mal(3, zeile(p, a, null))))).toContain("trifft es ungefähr");
    }
  });

  it("verallgemeinert eine einzelne Unannehmlichkeit nicht", () => {
    const text = describeSummary(summarise([zeile(9, 1, false), ...mal(3, zeile(null, null, false))]));
    expect(text).toContain("Befürchtung");
    expect(text).not.toContain("unangenehmer");
  });

  it("erkennt Ansprechen an jeder der beiden Fähigkeiten", () => {
    expect([["Z1"], ["M1"], ["B4"]].map(isApproach)).toEqual([true, true, false]);
  });

  it("zählt im Tagesplan Befunde und Missionen", () => {
    const now = new Date("2026-06-10T12:00:00Z");
    const plan = (befunde: number, missionen: number) =>
      dailyPlan({
        now,
        talks: [],
        evaluationTimes: Array.from({ length: befunde }, () => now),
        missionTimes: Array.from({ length: missionen }, () => now),
        unresolvedCalibrations: 0,
      }).slice(2).map((s) => s.detail);
    expect(plan(0, 0)).toEqual(["Noch kein Gespräch zu Ende geführt.", "Heute noch keine."]);
    expect(plan(1, 1)).toEqual(["Feedback zu 1 Stelle.", "1 heute angelegt."]);
    expect(plan(2, 0)[0]).toBe("Feedback zu 2 Stellen.");
  });

  it("beugt die Datenbasis und übersetzt die Belastbarkeit", () => {
    const basis = (dataPoints: number) => describeBasis("Zuhören", { dataPoints, estimate: 5, confidence: "insufficient" });
    expect(basis(1)).toContain("1 Gespräch.");
    expect(basis(2)).toContain("2 Gespräche.");
    expect(["low", "medium", "high", "insufficient"].map(confidenceLabel)).toEqual(["niedrig", "mittel", "hoch", "nicht ausreichend"]);
  });
});
