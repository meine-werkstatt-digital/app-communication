/**
 * Auswertung der Kalibrierung: Vorhersage gegen Realität.
 *
 * Das ist die wichtigste Einzelmetrik der App. Sie misst nicht Leistung,
 * sondern wie gut der Nutzer soziale Situationen vorhersagt, und ist damit
 * gegen Selbsttäuschung robuster als jeder Score
 * (docs/06-trainingsmethodik.md).
 */
import { anzahl, dezimal } from "./labels";

export type CalibrationRow = {
  predictedRejectionPct: number | null;
  predictedDiscomfort: number | null;
  actualDiscomfort: number | null;
  predictedFear: string | null;
  fearMaterialized: boolean | null;
  resolvedAt: Date | null;
  /** Ging es darum, jemanden anzusprechen? Ohne Angabe: ja. */
  approach?: boolean;
};

export type CalibrationSummary = {
  resolved: number;
  /** Mittlere Überschätzung der Unannehmlichkeit. Positiv heisst: schlimmer erwartet als erlebt. */
  discomfortGap: number | null;
  /** Missionen, auf denen dieser Mittelwert beruht. */
  gapCount: number;
  /** Anteil der Fälle, in denen die konkrete Befürchtung eingetreten ist. */
  fearRate: number | null;
  /** Missionen mit vorhergesagter und aufgelöster Befürchtung. */
  fearCount: number;
  /** Mittlere vorhergesagte Ablehnungswahrscheinlichkeit beim Ansprechen, in Prozent. */
  avgPredictedRejection: number | null;
  rejectionCount: number;
  /** Reicht die Datenlage für eine Aussage? */
  confidence: "insufficient" | "low" | "medium";
};

const MIN_FOR_LOW = 3;
const MIN_FOR_MEDIUM = 8;

function hasGap(r: Pick<CalibrationRow, "predictedDiscomfort" | "actualDiscomfort">): boolean {
  return r.predictedDiscomfort !== null && r.actualDiscomfort !== null;
}

function hasFear(r: Pick<CalibrationRow, "predictedFear" | "fearMaterialized">): boolean {
  return r.predictedFear !== null && r.fearMaterialized !== null;
}

/**
 * Geht es in der Mission ums Ansprechen (Z1, M1)? Nur dort passt der Vergleich
 * mit der Forschung zu Gesprächsversuchen mit Fremden. Ob ein Folgetermin
 * zustande kommt, ist eine andere Frage (E72). Ohne Vorlage ist es unbekannt.
 */
export function isApproach(skillIds: string[]): boolean {
  return skillIds.includes("Z1") || skillIds.includes("M1");
}

/** Die eigene Erwartung beim Ansprechen gegen die Forschung (P4), ab drei Missionen. */
export function describeRejection(s: CalibrationSummary): string | null {
  if (s.avgPredictedRejection === null || s.rejectionCount < MIN_FOR_LOW) return null;
  return (
    `Beim Ansprechen erwartest du im Schnitt zu ${Math.round(s.avgPredictedRejection)} Prozent, ` +
    "dass es schiefgeht. In der Forschung führten 87 Prozent der Gesprächsversuche mit Fremden " +
    "bereits bei der ersten angesprochenen Person zu einem Gespräch. " +
    `Basis für deinen Wert: ${s.rejectionCount} Missionen${s.rejectionCount < MIN_FOR_MEDIUM ? ", wenig belastbar" : ""}.`
  );
}

/** Vorhersage und Ergebnis einer Mission, nur soweit beides vorliegt. */
export function describeComparison(r: Omit<CalibrationRow, "resolvedAt">): string {
  const parts: string[] = [];
  if (hasGap(r)) parts.push(`Erwartet: ${r.predictedDiscomfort} / Erlebt: ${r.actualDiscomfort}`);
  if (hasFear(r)) {
    parts.push(r.fearMaterialized ? "Befürchtung eingetreten" : "Befürchtung nicht eingetreten");
  }
  return parts.join(" · ");
}

export function summarise(rows: CalibrationRow[]): CalibrationSummary {
  // Eine uebersprungene Mission hat keine Realitaet: weder Befuerchtung noch
  // Unannehmlichkeit. Sie zaehlt nicht, sonst sieht "nicht gemacht" aus wie
  // "Befuerchtung nicht eingetreten". Dasselbe gilt ohne Vorhersage: wo nichts
  // erwartet wurde, gibt es nichts zu vergleichen.
  const resolved = rows.filter((r) => r.resolvedAt !== null && (hasGap(r) || hasFear(r)));

  const gaps = resolved
    .filter(hasGap)
    .map((r) => (r.predictedDiscomfort as number) - (r.actualDiscomfort as number));

  const fears = resolved.filter(hasFear);
  const rejections = rows
    .filter((r) => r.approach !== false)
    .map((r) => r.predictedRejectionPct)
    .filter((v): v is number => v !== null);

  // Nicht jede Mission hat beide Angaben. Ob es für eine Aussage reicht,
  // entscheidet deshalb jede Angabe für sich (E69).
  const basis = Math.max(gaps.length, fears.length);

  return {
    resolved: resolved.length,
    gapCount: gaps.length,
    fearCount: fears.length,
    rejectionCount: rejections.length,
    discomfortGap: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null,
    fearRate: fears.length
      ? fears.filter((r) => r.fearMaterialized).length / fears.length
      : null,
    avgPredictedRejection: rejections.length
      ? rejections.reduce((a, b) => a + b, 0) / rejections.length
      : null,
    confidence:
      basis >= MIN_FOR_MEDIUM
        ? "medium"
        : basis >= MIN_FOR_LOW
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
    return s.resolved < MIN_FOR_LOW
      ? `${anzahl(s.resolved, "abgeschlossene Mission", "abgeschlossene Missionen")} mit Vorhersage: Das reicht noch nicht für eine Aussage. Ab ${MIN_FOR_LOW} steht hier, wie gut deine Erwartungen zutreffen.`
      : `${s.resolved} Missionen sind abgeschlossen, aber keine Angabe liegt oft genug vor. Ab ${MIN_FOR_LOW} Missionen mit derselben Vorhersage steht hier eine Aussage.`;
  }

  const basis = (n: number) =>
    ` Basis: ${n} Missionen${n < MIN_FOR_MEDIUM ? ", wenig belastbar" : ""}.`;
  const parts: string[] = [];
  if (s.discomfortGap !== null && s.gapCount >= MIN_FOR_LOW) {
    const gap = dezimal(Math.abs(s.discomfortGap));
    parts.push(
      (s.discomfortGap > 0.5
        ? `Du erwartest es im Schnitt um ${gap} Punkte unangenehmer, als es dann ist.`
        : s.discomfortGap < -0.5
          ? `Es ist im Schnitt um ${gap} Punkte unangenehmer, als du erwartest.`
          : "Deine Einschätzung der Unannehmlichkeit trifft es ungefähr.") + basis(s.gapCount),
    );
  }
  if (s.fearRate !== null && s.fearCount >= MIN_FOR_LOW) {
    parts.push(
      `Deine konkrete Befürchtung ist in ${Math.round(s.fearRate * 100)} Prozent der Fälle eingetreten.` +
        basis(s.fearCount),
    );
  }
  return parts.join(" ");
}
