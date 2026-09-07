/**
 * Fortschritt pro Faehigkeit ueber Sessions hinweg.
 *
 * Bewusst ein laufender Mittelwert und kein Modell: bei einem Nutzer und
 * wenigen Dutzend Datenpunkten ist alles Kompliziertere Pseudo-Praezision.
 * Wichtiger als der Wert ist die Angabe, wie belastbar er ist.
 */

export type Progress = {
  dataPoints: number;
  estimate: number | null;
  confidence: Confidence;
};

export type Confidence = "insufficient" | "low" | "medium";

/** Unter dieser Zahl an Gespraechen wird kein Wert angezeigt. */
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

/** Ein Satz zum Stand, oder die ausdrueckliche Aussage, dass die Daten fehlen. */
export function describeProgress(skillName: string, p: Progress): string {
  if (p.confidence === "insufficient" || p.estimate === null) {
    return `${skillName}: noch keine belastbare Aussage, Basis ${p.dataPoints} ${
      p.dataPoints === 1 ? "Gespräch" : "Gespräche"
    }.`;
  }
  const belastbar = p.confidence === "low" ? ", wenig belastbar" : "";
  return `${skillName}: ${p.estimate.toFixed(1)} von 10 über ${p.dataPoints} Gespräche${belastbar}.`;
}
