/**
 * Vorbereitung auf eine konkrete Veranstaltung.
 *
 * Bewusst eine Regel und kein Modellaufruf: welche drei Fähigkeiten vor einem
 * Unternehmertag zählen, haengt am Veranstaltungstyp und nicht am Tagesform
 * eines Sprachmodells. Damit funktioniert die Vorbereitung auch ohne API-Key,
 * ist kostenlos und testbar.
 */

import { tagesnummer } from "./zeit";

export const EVENT_TYPES = ["unternehmertag", "messe", "bni", "konferenz", "abendveranstaltung"] as const;

export type EventType = (typeof EVENT_TYPES)[number];

/** Ohne Angabe und bei einem Typ, den es nicht mehr gibt. */
export const STANDARD_EVENT_TYPE: EventType = "unternehmertag";

export const istEventType = (wert: unknown): wert is EventType =>
  EVENT_TYPES.some((t) => t === wert);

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

/**
 * Stichwörter aus dem Freitext zur Veranstaltung.
 *
 * Annahme, nicht belegt, wie FOCUS. Reiner Wortvergleich: "keine Handwerker"
 * trifft genauso wie "Handwerker". Deshalb zeigt die Seite, was erkannt wurde.
 */
const AUDIENCE_RULES: Array<{ label: string; pattern: RegExp; skills: string[] }> = [
  { label: "Entscheider", pattern: /geschäftsführ|inhaber|\bchefs?\b|entscheider/i, skills: ["B3", "B5"] },
  {
    label: "Handwerksbetriebe",
    pattern: /handwerk|tischler|schreiner|dachdeck|\bshk\b|sanitär|elektriker|bauunternehm|baubetrieb/i,
    skills: ["B2", "W2"],
  },
  { label: "Verbände und Innungen", pattern: /innung|obermeister|verband|kammer|kreishandwerker/i, skills: ["B3", "B4"] },
  { label: "Du kennst dort niemanden", pattern: /niemand|zum ersten mal|erstmals|unbekannt/i, skills: ["M1", "Z2"] },
  { label: "Bekannte Kontakte", pattern: /bestandskund|wiedersehen|kennen mich|\bbekannte/i, skills: ["B4", "M7"] },
  { label: "Aussteller und Stände", pattern: /aussteller|messestand|zulieferer/i, skills: ["M2", "B1"] },
];

export function readAudience(text: string): { labels: string[]; skills: string[] } {
  const hits = AUDIENCE_RULES.filter((rule) => rule.pattern.test(text));
  return {
    labels: hits.map((h) => h.label),
    skills: [...new Set(hits.flatMap((h) => h.skills))],
  };
}

/**
 * Missionen der Welt dating_social. Die Vorlagen tragen keine Welt, wohl aber
 * eine feste Kennung, und Kennungen ändern sich nie (Regel 6 in CLAUDE.md).
 */
export function isDatingMission(templateId: string): boolean {
  return templateId.startsWith("mi_ds_");
}

export type EventPlan = {
  /** Was im Freitext erkannt wurde. Leer, wenn nichts passte oder nichts da war. */
  recognized: string[];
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

/** Das Szenario, das genau dort spielt, gehört immer dazu. */
const VENUE: Partial<Record<EventType, string>> = {
  messe: "sc_messestand_besucher",
  bni: "sc_bni_einzelgespraech",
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
    text: "Beende Gespräche selbst, statt sie auslaufen zu lassen. Nur etwa 16 Prozent der Gespräche enden, wenn jemand es will.",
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
  /** Aus der Datenbank, also irgendein Text. Unbekanntes gilt als Standardtyp. */
  type: string;
  scenarios: ScenarioLike[];
  missionTemplates: MissionTemplateLike[];
  audience?: string | null;
}): EventPlan {
  // Ein unbekannter Typ ließ die Seite abstürzen, und der Knopf zum Entfernen der
  // Veranstaltung steht auf genau dieser Seite (E91).
  const type = istEventType(input.type) ? input.type : STANDARD_EVENT_TYPE;
  const audience = readAudience(input.audience ?? "");
  const boosted = new Set(audience.skills);
  const focusSkills = [...new Set([...audience.skills, ...FOCUS[type]])];
  // Was aus dem Freitext kommt, zählt doppelt zusätzlich zum Veranstaltungstyp.
  const weight = (skills: string[]) =>
    skills.reduce(
      (sum, s) => sum + (focusSkills.includes(s) ? 1 : 0) + (boosted.has(s) ? 2 : 0),
      0,
    );

  // Szenarien nach Trefferzahl der Fokusfähigkeiten, dann nach Schwierigkeit.
  const ranked = input.scenarios
    .map((s) => ({
      scenario: s,
      hits: weight(s.targetSkills),
    }))
    .filter((r) => r.hits > 0)
    .sort((a, b) => {
      const here = (id: string) => Number(id === VENUE[type]);
      return (
        here(b.scenario.id) - here(a.scenario.id) ||
        b.hits - a.hits ||
        a.scenario.difficulty - b.scenario.difficulty
      );
    });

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
  // Decken schon ein oder zwei alles ab, füllen die nächstbesten auf.
  const combination = (s: ScenarioLike) => [...s.targetSkills].sort().join();
  const used = new Set(trainings.map(combination));
  for (const { scenario } of ranked) {
    if (trainings.length === 3) break;
    if (used.has(combination(scenario))) continue;
    used.add(combination(scenario));
    trainings.push(scenario);
  }
  trainings.sort((a, b) => a.difficulty - b.difficulty);

  // Missionen: die passendsten zwei, aufsteigend nach Level.
  // Fähigkeiten wie "Grenzen annehmen" gibt es in beiden Welten. Eine
  // Dating-Aufgabe hat auf dem Innungsabend nichts verloren.
  const missions = input.missionTemplates
    .filter((m) => !isDatingMission(m.id))
    .filter((m) => m.skillIds.some((skill) => focusSkills.includes(skill)))
    // Gewichtet wie die Trainings. Sonst kämen immer die zwei höchsten Stufen,
    // auch für jemanden, der dort niemanden kennt (E74).
    .sort((a, b) => weight(a.skillIds) - weight(b.skillIds) || a.level - b.level)
    .slice(-2)
    .sort((a, b) => a.level - b.level);

  const reminders = REMINDERS.filter(
    (r) => !r.forTypes || r.forTypes.includes(type),
  ).map(({ text, principleId }) => ({ text, principleId }));

  return { recognized: audience.labels, focusSkills, trainings, missions, reminders };
}

/** Wie viele Tage bis zur Veranstaltung. Negativ heisst: liegt zurück. */
export function daysUntil(date: Date, now = new Date()): number {
  return tagesnummer(date) - tagesnummer(now);
}

/** Ein Satz zum zeitlichen Abstand, damit die Vorbereitung passend ausfällt. */
export function describeTiming(days: number): string {
  if (days < 0) return "Die Veranstaltung liegt zurück.";
  if (days === 0) return "Heute. Für ein Training reicht die Zeit noch, für zwei knapp.";
  if (days === 1) return "Morgen. Ein Training heute, eines morgen früh.";
  if (days <= 7) return `In ${days} Tagen. Genug Zeit für alle Trainings, verteilt statt am Stück.`;
  return `In ${days} Tagen. Noch früh, ein Training pro Woche reicht.`;
}
