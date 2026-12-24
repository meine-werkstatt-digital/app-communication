/**
 * Auswertung der Kalibrierung: Vorhersage gegen Realität.
 *
 * Das ist die wichtigste Einzelmetrik der App. Sie misst nicht Leistung,
 * sondern wie gut der Nutzer soziale Situationen vorhersagt, und ist damit
 * gegen Selbsttäuschung robuster als jeder Score
 * (docs/06-trainingsmethodik.md).
 */
import { dezimal } from "./labels";

export type CalibrationRow = {
  predictedRejectionPct: number | null;
  predictedDiscomfort: number | null;
  actualDiscomfort: number | null;
  fearMaterialized: boolean | null;
  resolvedAt: Date | null;
};

export type CalibrationSummary = {
  resolved: number;
  /** Mittlere Überschätzung der Unannehmlichkeit. Positiv heisst: schlimmer erwartet als erlebt. */
  discomfortGap: number | null;
  /** Anteil der Fälle, in denen die konkrete Befürchtung eingetreten ist. */
  fearRate: number | null;
  /** Mittlere vorhergesagte Ablehnungswahrscheinlichkeit in Prozent. */
  avgPredictedRejection: number | null;
  /** Reicht die Datenlage für eine Aussage? */
  confidence: "insufficient" | "low" | "medium";
};

const MIN_FOR_LOW = 3;
const MIN_FOR_MEDIUM = 8;

export function summarise(rows: CalibrationRow[]): CalibrationSummary {
  // Eine uebersprungene Mission hat keine Realitaet: weder Befuerchtung noch
  // Unannehmlichkeit. Sie zaehlt nicht, sonst sieht "nicht gemacht" aus wie
  // "Befuerchtung nicht eingetreten".
  const resolved = rows.filter(
    (r) => r.resolvedAt !== null && (r.fearMaterialized !== null || r.actualDiscomfort !== null),
  );

  const gaps = resolved
    .filter((r) => r.predictedDiscomfort !== null && r.actualDiscomfort !== null)
    .map((r) => (r.predictedDiscomfort as number) - (r.actualDiscomfort as number));

  const fears = resolved.filter((r) => r.fearMaterialized !== null);
  const rejections = rows
    .map((r) => r.predictedRejectionPct)
    .filter((v): v is number => v !== null);

  return {
    resolved: resolved.length,
    discomfortGap: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null,
    fearRate: fears.length
      ? fears.filter((r) => r.fearMaterialized).length / fears.length
      : null,
    avgPredictedRejection: rejections.length
      ? rejections.reduce((a, b) => a + b, 0) / rejections.length
      : null,
    confidence:
      resolved.length >= MIN_FOR_MEDIUM
        ? "medium"
        : resolved.length >= MIN_FOR_LOW
          ? "low"
          : "insufficient",
  };
}

/**
 * Formuliert den Befund in einem Satz, oder sagt ausdrücklich, dass die
 * Datenlage nicht reicht. Kein erfundener Trend.
 */
export function describe(s: CalibrationSummary): string {
  if (s.confidence === "insufficient") {
    return `Für eine Aussage über deine Kalibrierung reichen ${s.resolved === 1 ? "1 aufgelöste Mission" : `${s.resolved} aufgelöste Missionen`} nicht. Ab ${MIN_FOR_LOW} sage ich etwas dazu.`;
  }

  const parts: string[] = [];
  if (s.discomfortGap !== null) {
    const gap = dezimal(Math.abs(s.discomfortGap));
    parts.push(
      s.discomfortGap > 0.5
        ? `Du erwartest es im Schnitt um ${gap} Punkte unangenehmer, als es dann ist.`
        : s.discomfortGap < -0.5
          ? `Es ist im Schnitt um ${gap} Punkte unangenehmer, als du erwartest.`
          : "Deine Einschätzung der Unannehmlichkeit trifft es ungefähr.",
    );
  }
  if (s.fearRate !== null) {
    parts.push(
      `Deine konkrete Befürchtung ist in ${Math.round(s.fearRate * 100)} Prozent der Fälle eingetreten.`,
    );
  }
  parts.push(
    s.confidence === "low"
      ? `Basis: ${s.resolved} Missionen, wenig belastbar.`
      : `Basis: ${s.resolved} Missionen.`,
  );
  return parts.join(" ");
}
