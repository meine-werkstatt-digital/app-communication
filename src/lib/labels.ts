/** Deutsche Beschriftungen fuer Werte, die in der Datenbank englisch stehen. */

export function endedByLabel(endedBy: string | null): string {
  if (endedBy === "persona_exit") return "von der Figur beendet";
  if (endedBy === "user") return "von dir beendet";
  if (endedBy === "limit") return "Höchstlänge erreicht";
  return "offen";
}

export function confidenceLabel(confidence: string): string {
  if (confidence === "low") return "niedrig";
  if (confidence === "medium") return "mittel";
  if (confidence === "high") return "hoch";
  return "nicht ausreichend";
}

export function minutesLabel(seconds: number): string {
  const minutes = Math.round(seconds / 60) || 1;
  return minutes === 1 ? "1 Minute" : `${minutes} Minuten`;
}
