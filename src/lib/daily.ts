/**
 * Der Tagesablauf: 15 Minuten in vier Schritten.
 *
 * Kein Assistent, der durchführt, sondern eine Liste mit Zustand. Der Nutzer
 * kann springen, sieht aber jederzeit, was heute noch offen ist. Der Zustand
 * wird aus den Daten abgeleitet und nirgends zusätzlich gespeichert: was heute
 * passiert ist, steht ohnehin schon in den Tabellen.
 */

import { tag, tagesnummer } from "./zeit";

export type DailyStepId = "warmup" | "conversation" | "feedback" | "mission";

export type DailyStep = {
  id: DailyStepId;
  title: string;
  minutes: number;
  done: boolean;
  detail: string;
};

export type DailyInput = {
  now: Date;
  /** Startzeitpunkte der Gespräche mit mindestens einem eigenen Beitrag. */
  sessionStarts: Date[];
  /** Zeitpunkte der erstellten Bewertungen. */
  evaluationTimes: Date[];
  /** Zeitpunkte abgeschlossener Auswertungen, auch ohne belegbaren Befund. */
  finishedJobTimes: Date[];
  /** Zeitpunkte der angelegten Missionen. */
  missionTimes: Date[];
  /** Offene Missionen, deren Vorhersage noch nicht aufgelöst ist. */
  unresolvedCalibrations: number;
};

export function isSameDay(a: Date, b: Date): boolean {
  return tag(a) === tag(b);
}

function countToday(dates: Date[], now: Date): number {
  return dates.filter((d) => isSameDay(d, now)).length;
}

export function dailyPlan(input: DailyInput): DailyStep[] {
  const sessions = countToday(input.sessionStarts, input.now);
  const evaluations = countToday(input.evaluationTimes, input.now);
  const finished = countToday(input.finishedJobTimes, input.now);
  const missions = countToday(input.missionTimes, input.now);

  return [
    {
      id: "warmup",
      title: "Aufwärmen und Kalibrierung",
      minutes: 2,
      // Der Warmup selbst wird nicht abgehakt, es gibt nichts zu speichern.
      // Erledigt heißt hier: keine Vorhersage steht mehr offen.
      done: input.unresolvedCalibrations === 0,
      detail:
        input.unresolvedCalibrations === 0
          ? "Keine offene Vorhersage."
          : `${input.unresolvedCalibrations} Vorhersage${
              input.unresolvedCalibrations === 1 ? "" : "n"
            } noch nicht aufgelöst.`,
    },
    {
      id: "conversation",
      title: "Gespräch",
      minutes: 8,
      done: sessions > 0,
      detail: sessions === 0 ? "Heute noch keins." : `${sessions} heute.`,
    },
    {
      id: "feedback",
      title: "Feedback und ein Replay",
      minutes: 3,
      // Auch "kein Befund belegbar" ist ein gültiger Ausgang.
      done: evaluations > 0 || finished > 0,
      detail:
        evaluations === 0
          ? finished > 0
            ? "Ausgewertet, ohne belegbaren Befund."
            : "Noch nichts ausgewertet."
          : `${evaluations} ${evaluations === 1 ? "Befund" : "Befunde"} heute.`,
    },
    {
      id: "mission",
      title: "Mission für die echte Welt",
      minutes: 2,
      done: missions > 0,
      detail: missions === 0 ? "Heute noch keine." : `${missions} heute angelegt.`,
    },
  ];
}

/**
 * Der erste offene Schritt, oder null wenn alles erledigt ist.
 *
 * Nach dem Gespräch ist Aufwärmen kein nächster Schritt mehr. Ohne diese
 * Ausnahme zeigt eine Mission für nächste Woche den Knopf bis dahin jeden Tag
 * auf das Aufwärmen, und Feedback und Mission kommen nie dran.
 */
export function nextStep(steps: DailyStep[]): DailyStep | null {
  const talked = steps.some((s) => s.id === "conversation" && s.done);
  return steps.find((s) => !s.done && !(talked && s.id === "warmup")) ?? null;
}

/**
 * Wählt die Aufwärmübung des Tages.
 *
 * Deterministisch nach Datum: an einem Tag steht dieselbe Übung, egal wie oft
 * die Seite geladen wird, und über die Woche wird gewechselt.
 */
export function warmupForDay<T>(warmups: T[], date: Date): T | null {
  if (warmups.length === 0) return null;
  return warmups[tagesnummer(date) % warmups.length];
}
