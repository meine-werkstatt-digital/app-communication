/**
 * Fortschritt pro Fähigkeit über Sessions hinweg.
 *
 * Bewusst ein laufender Mittelwert und kein Modell: bei einem Nutzer und
 * wenigen Dutzend Datenpunkten ist alles Kompliziertere Pseudo-Präzision.
 * Wichtiger als der Wert ist die Angabe, wie belastbar er ist.
 */

import { dezimal } from "./labels";

export type Progress = {
  dataPoints: number;
  estimate: number | null;
  confidence: Confidence;
};

export type Confidence = "insufficient" | "low" | "medium";

/** Unter dieser Zahl an Gesprächen wird kein Wert angezeigt. */
export const MIN_FOR_LOW = 3;
export const MIN_FOR_MEDIUM = 8;

export function confidenceFor(dataPoints: number): Confidence {
  if (dataPoints >= MIN_FOR_MEDIUM) return "medium";
  if (dataPoints >= MIN_FOR_LOW) return "low";
  return "insufficient";
}

/** Verrechnet eine neue Bewertung mit dem bisherigen Stand. */
export function updateProgress(previous: Progress | null, score: number): Progress {
  const clamped = Math.max(0, Math.min(10, score));
  const dataPoints = (previous?.dataPoints ?? 0) + 1;
  const estimate =
    previous?.estimate === null || previous === null
      ? clamped
      : (previous.estimate * previous.dataPoints + clamped) / dataPoints;

  return { dataPoints, estimate, confidence: confidenceFor(dataPoints) };
}

export type ScoredFinding = {
  sessionId: string;
  skillId: string;
  score: number | null;
  createdAt: Date;
};

/**
 * Der Stand, berechnet aus den vorhandenen Bewertungen.
 *
 * Bewusst neu gerechnet statt fortgeschrieben: ein Replay verwirft die
 * Bewertung, und ein fortgeschriebener Wert behielte ihren Anteil. Ein
 * Gespräch ist pro Fähigkeit genau ein Datenpunkt.
 */
export function progressFromEvaluations(
  findings: ScoredFinding[],
): Array<Progress & { skillId: string; updatedAt: Date }> {
  const perSkill = new Map<string, Map<string, { scores: number[]; at: Date }>>();
  const sorted = [...findings].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  for (const f of sorted) {
    if (f.score === null) continue;
    const sessions = perSkill.get(f.skillId) ?? new Map<string, { scores: number[]; at: Date }>();
    const entry = sessions.get(f.sessionId) ?? { scores: [], at: f.createdAt };
    entry.scores.push(f.score);
    entry.at = f.createdAt;
    sessions.set(f.sessionId, entry);
    perSkill.set(f.skillId, sessions);
  }

  return [...perSkill].map(([skillId, sessions]) => {
    let progress: Progress | null = null;
    let updatedAt = new Date(0);
    for (const { scores, at } of sessions.values()) {
      progress = updateProgress(progress, scores.reduce((a, b) => a + b, 0) / scores.length);
      if (at > updatedAt) updatedAt = at;
    }
    return { skillId, updatedAt, ...(progress as Progress) };
  });
}

/**
 * Wie gut eine Fähigkeit belegt ist, ohne den Wert zu nennen. Der Wert steht
 * eingeklappt daneben (E14).
 */
export function describeBasis(skillName: string, p: Progress): string {
  if (p.confidence === "insufficient" || p.estimate === null) return describeProgress(skillName, p);
  return `${skillName}: Basis ${p.dataPoints} Gespräche${p.confidence === "low" ? ", wenig belastbar" : ""}.`;
}

/** Ein Satz zum Stand, oder die ausdrückliche Aussage, dass die Daten fehlen. */
export function describeProgress(skillName: string, p: Progress): string {
  if (p.confidence === "insufficient" || p.estimate === null) {
    return `${skillName}: noch keine belastbare Aussage, Basis ${p.dataPoints} ${
      p.dataPoints === 1 ? "Gespräch" : "Gespräche"
    }.`;
  }
  const belastbar = p.confidence === "low" ? ", wenig belastbar" : "";
  return `${skillName}: ${dezimal(p.estimate)} von 10 über ${p.dataPoints} Gespräche${belastbar}.`;
}
