import { describe, expect, it } from "vitest";
import { dailyPlan, nextStep, warmupForDay, type DailyInput } from "@/lib/daily";

const now = new Date("2026-09-08T14:00:00+02:00");
const today = (h: number) => new Date(`2026-09-08T${String(h).padStart(2, "0")}:00:00+02:00`);
const yesterday = new Date("2026-09-07T14:00:00+02:00");

const seit = (startedAt: Date, endedAt: Date | null = null) => ({ startedAt, endedAt });

const base: DailyInput = {
  now,
  talks: [],
  evaluationTimes: [],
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
    const steps = dailyPlan({ ...base, talks: [seit(yesterday)] });
    expect(steps.find((s) => s.id === "conversation")?.done).toBe(false);
  });

  it("hakt das Gespräch ab, sobald heute eins lief", () => {
    const steps = dailyPlan({ ...base, talks: [seit(yesterday), seit(today(9))] });
    const conversation = steps.find((s) => s.id === "conversation");
    expect(conversation?.done).toBe(true);
    expect(conversation?.detail).toContain("1 heute");
  });

  it("zählt ein gestern begonnenes Gespräch, das heute zu Ende ging, genau einmal", () => {
    const zu = (talk: DailyInput["talks"][number]) =>
      dailyPlan({ ...base, talks: [talk] }).find((s) => s.id === "conversation")?.detail;
    expect(zu(seit(yesterday, today(9)))).toBe("1 heute.");
    expect(zu(seit(today(9), today(10)))).toBe("1 heute.");
    expect(zu(seit(yesterday, yesterday))).toBe("Heute noch keins.");
  });

  it("trennt die Tage um Mitternacht in Berlin", () => {
    const spaet = dailyPlan({ ...base, missionTimes: [new Date("2026-09-07T23:59:00+02:00")] });
    const frueh = dailyPlan({ ...base, missionTimes: [new Date("2026-09-08T00:01:00+02:00")] });
    expect([spaet, frueh].map((p) => p.find((s) => s.id === "mission")?.done)).toEqual([false, true]);
  });

  it("meldet fehlende Ergebnisse mit richtiger Einzahl und Mehrzahl", () => {
    expect(dailyPlan({ ...base, unresolvedCalibrations: 1 })[0]?.detail).toContain(
      "Bei 1 Mission fehlt",
    );
    expect(dailyPlan({ ...base, unresolvedCalibrations: 3 })[0]?.detail).toContain(
      "Bei 3 Missionen fehlt",
    );
  });
});

describe("nextStep", () => {
  it("zeigt den ersten offenen Schritt", () => {
    const steps = dailyPlan({ ...base, talks: [seit(today(9))] });
    // Warmup ist erledigt (keine offene Vorhersage), Gespräch auch.
    expect(nextStep(steps)?.id).toBe("feedback");
  });

  it("hakt ein Gespräch ohne bewertete Fähigkeit ab", () => {
    const feedback = dailyPlan({ ...base, talks: [seit(today(9), today(9))] }).find((s) => s.id === "feedback");
    expect(feedback?.done).toBe(true);
    expect(feedback?.detail).toBe("Zu Ende geführt, ohne bewertete Fähigkeit.");
  });

  it("gibt null zurück, wenn alles erledigt ist", () => {
    const steps = dailyPlan({
      ...base,
      talks: [seit(today(9))],
      evaluationTimes: [today(9)],
      missionTimes: [today(10)],
    });
    expect(nextStep(steps)).toBeNull();
  });

  it("bleibt nach dem Gespräch nicht am Aufwärmen hängen", () => {
    // Eine Mission für nächste Woche hält die Vorhersage bis dahin offen.
    const steps = dailyPlan({ ...base, unresolvedCalibrations: 1, talks: [seit(today(9))] });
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
