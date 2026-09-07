/**
 * Vorbereitung auf eine konkrete Veranstaltung.
 *
 * Bewusst eine Regel und kein Modellaufruf: welche drei Fähigkeiten vor einem
 * Unternehmertag zählen, haengt am Veranstaltungstyp und nicht am Tagesform
 * eines Sprachmodells. Damit funktioniert die Vorbereitung auch ohne API-Key,
 * ist kostenlos und testbar.
 */

export type EventType = "messe" | "unternehmertag" | "bni" | "abendveranstaltung" | "konferenz";

export type ScenarioLike = {
  id: string;
  title: string;
  targetSkills: string[];
  difficulty: number;
  isWinnable: boolean;
};

export type MissionTemplateLike = {
  id: string;
  level: number;
  title: string;
  skillIds: string[];
};

export type EventPlan = {
  /** Die Fähigkeiten, auf die es bei diesem Typ ankommt, in Reihenfolge. */
  focusSkills: string[];
  /** Bis zu drei Trainings, leicht nach schwer. */
  trainings: ScenarioLike[];
  /** Bis zu zwei Missionen für die Veranstaltung selbst. */
  missions: MissionTemplateLike[];
  /** Kurze Erinnerungen, jede mit Prinzip-Referenz. */
  reminders: Array<{ text: string; principleId: string }>;
};

/**
 * Welche Fähigkeiten je Veranstaltungstyp zählen.
 *
 * Annahme, nicht belegt: die Zuordnung stammt aus dem Kompetenzmodell und der
 * Beschreibung der Veranstaltungstypen, nicht aus einer Untersuchung.
 */
const FOCUS: Record<EventType, string[]> = {
  messe: ["M1", "B1", "B2", "B4"],
  unternehmertag: ["M1", "B1", "B3", "B4"],
  bni: ["B3", "B4", "B2"],
  abendveranstaltung: ["M1", "M2", "M7", "B5"],
  konferenz: ["M1", "M2", "B1", "B4"],
};

const REMINDERS: Array<{ text: string; principleId: string; forTypes?: EventType[] }> = [
  {
    text: "Die Ablehnungswahrscheinlichkeit ist niedriger, als sie sich anfühlt. In einer Interventionsstudie kamen 87 Prozent der Gespräche bei der ersten angesprochenen Person zustande.",
    principleId: "P4",
  },
  {
    text: "Nach einer Antwort nicht das Thema wechseln. Die nächste Frage kommt aus dem letzten Satz deines Gegenübers.",
    principleId: "P1",
  },
  {
    text: "Frage nicht und beantworte sie dann selbst. Erzähle lieber direkt etwas über dich.",
    principleId: "P2",
  },
  {
    text: "Beende Gespräche selbst, statt sie auslaufen zu lassen. Nur etwa 15 Prozent der Gespräche enden, wenn jemand es will.",
    principleId: "P9",
  },
  {
    text: "Ein persönlicheres Thema kommt besser an, als du erwartest.",
    principleId: "P3",
  },
  {
    text: "Beim Übergang zum Geschäftlichen zählt die Frage nach den Folgen, nicht die Zahl der Fragen.",
    principleId: "P18",
    forTypes: ["messe", "unternehmertag", "bni", "konferenz"],
  },
];

export function planEvent(input: {
  type: EventType;
  scenarios: ScenarioLike[];
  missionTemplates: MissionTemplateLike[];
}): EventPlan {
  const focusSkills = FOCUS[input.type];

  // Szenarien nach Trefferzahl der Fokusfähigkeiten, dann nach Schwierigkeit.
  const ranked = input.scenarios
    .map((s) => ({
      scenario: s,
      hits: s.targetSkills.filter((skill) => focusSkills.includes(skill)).length,
    }))
    .filter((r) => r.hits > 0)
    .sort((a, b) => (b.hits !== a.hits ? b.hits - a.hits : a.scenario.difficulty - b.scenario.difficulty));

  // Keine zwei Trainings für dieselbe Fähigkeitskombination.
  const trainings: ScenarioLike[] = [];
  const covered = new Set<string>();
  for (const { scenario } of ranked) {
    const adds = scenario.targetSkills.some(
      (skill) => focusSkills.includes(skill) && !covered.has(skill),
    );
    if (!adds && trainings.length > 0) continue;
    trainings.push(scenario);
    for (const skill of scenario.targetSkills) covered.add(skill);
    if (trainings.length === 3) break;
  }
  trainings.sort((a, b) => a.difficulty - b.difficulty);

  // Missionen: die passendsten zwei, aufsteigend nach Level.
  const missions = input.missionTemplates
    .filter((m) => m.skillIds.some((skill) => focusSkills.includes(skill)))
    .sort((a, b) => a.level - b.level)
    .slice(-2)
    .sort((a, b) => a.level - b.level);

  const reminders = REMINDERS.filter(
    (r) => !r.forTypes || r.forTypes.includes(input.type),
  ).map(({ text, principleId }) => ({ text, principleId }));

  return { focusSkills, trainings, missions, reminders };
}

/** Wie viele Tage bis zur Veranstaltung. Negativ heisst: liegt zurück. */
export function daysUntil(date: Date, now = new Date()): number {
  const day = 86400000;
  const a = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((a - b) / day);
}

/** Ein Satz zum zeitlichen Abstand, damit die Vorbereitung passend ausfällt. */
export function describeTiming(days: number): string {
  if (days < 0) return "Die Veranstaltung liegt zurück.";
  if (days === 0) return "Heute. Für ein Training reicht die Zeit noch, für zwei knapp.";
  if (days === 1) return "Morgen. Ein Training heute, eines morgen früh.";
  if (days <= 7) return `In ${days} Tagen. Genug Zeit für alle drei Trainings, verteilt statt am Stück.`;
  return `In ${days} Tagen. Noch früh, ein Training pro Woche reicht.`;
}
