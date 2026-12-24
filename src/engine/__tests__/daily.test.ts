import { describe, expect, it } from "vitest";
import { dailyPlan, nextStep, warmupForDay, type DailyInput } from "@/lib/daily";

const now = new Date("2026-09-08T14:00:00+02:00");
const today = (h: number) => new Date(`2026-09-08T${String(h).padStart(2, "0")}:00:00+02:00`);
const yesterday = new Date("2026-09-07T14:00:00+02:00");

const base: DailyInput = {
  now,
  sessionStarts: [],
  evaluationTimes: [],
  finishedJobTimes: [],
  missionTimes: [],
  unresolvedCalibrations: 0,
};

describe("dailyPlan", () => {
  it("ergibt vier Schritte mit zusammen 15 Minuten", () => {
    const steps = dailyPlan(base);
    expect(steps).toHaveLength(4);
    expect(steps.reduce((sum, s) => sum + s.minutes, 0)).toBe(15);
  });

  it("zählt nur, was heute passiert ist", () => {
    const steps = dailyPlan({ ...base, sessionStarts: [yesterday] });
    expect(steps.find((s) => s.id === "conversation")?.done).toBe(false);
  });

  it("hakt das Gespräch ab, sobald heute eins lief", () => {
    const steps = dailyPlan({ ...base, sessionStarts: [yesterday, today(9)] });
    const conversation = steps.find((s) => s.id === "conversation");
    expect(conversation?.done).toBe(true);
    expect(conversation?.detail).toContain("1 heute");
  });

  it("meldet offene Vorhersagen mit richtiger Einzahl und Mehrzahl", () => {
    expect(dailyPlan({ ...base, unresolvedCalibrations: 1 })[0].detail).toContain(
      "1 Vorhersage noch nicht",
    );
    expect(dailyPlan({ ...base, unresolvedCalibrations: 3 })[0].detail).toContain(
      "3 Vorhersagen noch nicht",
    );
  });
});

describe("nextStep", () => {
  it("zeigt den ersten offenen Schritt", () => {
    const steps = dailyPlan({ ...base, sessionStarts: [today(9)] });
    // Warmup ist erledigt (keine offene Vorhersage), Gespräch auch.
    expect(nextStep(steps)?.id).toBe("feedback");
  });

  it("hakt eine Auswertung ohne belegbaren Befund ab", () => {
    const feedback = dailyPlan({ ...base, finishedJobTimes: [today(9)] }).find((s) => s.id === "feedback");
    expect(feedback?.done).toBe(true);
    expect(feedback?.detail).toBe("Ausgewertet, ohne belegbaren Befund.");
  });

  it("gibt null zurück, wenn alles erledigt ist", () => {
    const steps = dailyPlan({
      ...base,
      sessionStarts: [today(9)],
      evaluationTimes: [today(9)],
      missionTimes: [today(10)],
    });
    expect(nextStep(steps)).toBeNull();
  });

  it("bleibt nach dem Gespräch nicht am Aufwärmen hängen", () => {
    // Eine Mission für nächste Woche hält die Vorhersage bis dahin offen.
    const steps = dailyPlan({ ...base, unresolvedCalibrations: 1, sessionStarts: [today(9)] });
    expect(nextStep(steps)?.id).toBe("feedback");
  });

  it("beginnt bei der offenen Vorhersage", () => {
    expect(nextStep(dailyPlan({ ...base, unresolvedCalibrations: 2 }))?.id).toBe("warmup");
  });
});

describe("warmupForDay", () => {
  const list = ["a", "b", "c"];

  it("liefert an einem Tag immer dasselbe", () => {
    expect(warmupForDay(list, new Date("2026-09-08T08:00:00+02:00"))).toBe(
      warmupForDay(list, new Date("2026-09-08T22:00:00+02:00")),
    );
  });

  it("wechselt von Tag zu Tag", () => {
    expect(warmupForDay(list, new Date("2026-09-08T12:00:00+02:00"))).not.toBe(
      warmupForDay(list, new Date("2026-09-09T12:00:00+02:00")),
    );
  });

  it("kommt mit einer leeren Liste zurecht", () => {
    expect(warmupForDay([], now)).toBeNull();
  });
});
