/**
 * Der Tagesablauf: 15 Minuten in vier Schritten.
 *
 * Kein Assistent, der durchführt, sondern eine Liste mit Zustand. Der Nutzer
 * kann springen, sieht aber jederzeit, was heute noch offen ist. Der Zustand
 * wird aus den Daten abgeleitet und nirgends zusätzlich gespeichert: was heute
 * passiert ist, steht ohnehin schon in den Tabellen.
 */

import { anzahl } from "./labels";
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
  /** Geübte Gespräche: wann begonnen und, falls zu Ende geführt, wann. */
  talks: Array<{ startedAt: Date; endedAt: Date | null }>;
  /** Zeitpunkte der erstellten Bewertungen. */
  evaluationTimes: Date[];
  /** Zeitpunkte der angelegten Missionen. */
  missionTimes: Date[];
  /** Offene Missionen, deren Vorhersage noch nicht aufgelöst ist. */
  unresolvedCalibrations: number;
};

const ZWEI_TAGE = 2 * 86400000;

/**
 * Die Startseite zählt hier jeden Eintrag seit Beginn. Der Kalendertag ist teuer,
 * deshalb nur für die, die überhaupt von heute sein können (E94).
 */
function vonHeute(now: Date): (d: Date | null) => boolean {
  const heute = tag(now);
  return (d) =>
    d !== null && Math.abs(d.getTime() - now.getTime()) < ZWEI_TAGE && tag(d) === heute;
}

export function dailyPlan(input: DailyInput): DailyStep[] {
  const heute = vonHeute(input.now);
  // Auch ein gestern begonnenes Gespräch, das heute zu Ende ging, ist heute geübt.
  const sessions = input.talks.filter((t) => heute(t.startedAt) || heute(t.endedAt)).length;
  const evaluations = input.evaluationTimes.filter(heute).length;
  const ended = input.talks.filter((t) => heute(t.endedAt)).length;
  const missions = input.missionTimes.filter(heute).length;

  return [
    {
      id: "warmup",
      title: "Aufwärmen und Ergebnisse nachtragen",
      minutes: 2,
      // Der Warmup selbst wird nicht abgehakt, es gibt nichts zu speichern.
      // Erledigt heißt hier: keine Vorhersage steht mehr offen.
      done: input.unresolvedCalibrations === 0,
      detail:
        input.unresolvedCalibrations === 0
          ? "Kein Ergebnis offen."
          : `Bei ${anzahl(input.unresolvedCalibrations, "Mission", "Missionen")} fehlt das Ergebnis.`,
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
      title: "Feedback und ein neuer Versuch",
      minutes: 3,
      done: evaluations > 0 || ended > 0,
      detail:
        evaluations === 0
          ? ended > 0
            ? "Zu Ende geführt, ohne bewertete Fähigkeit."
            : "Noch kein Gespräch zu Ende geführt."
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
  return warmups[tagesnummer(date) % warmups.length] ?? null;
}
