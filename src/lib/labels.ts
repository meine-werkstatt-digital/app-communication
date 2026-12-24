/** Deutsche Beschriftungen fuer Werte, die in der Datenbank englisch stehen. */

export function endedByLabel(endedBy: string | null): string {
  if (endedBy === "persona_exit") return "von der Figur beendet";
  if (endedBy === "user") return "von dir beendet";
  if (endedBy === "limit") return "Höchstlänge erreicht";
  if (endedBy === "timeout") return "Wortlaut abgelaufen";
  return "offen";
}

export function confidenceLabel(confidence: string): string {
  if (confidence === "low") return "niedrig";
  if (confidence === "medium") return "mittel";
  if (confidence === "high") return "hoch";
  return "nicht ausreichend";
}

export function anzahl(n: number, ein: string, viele: string): string {
  return `${n} ${n === 1 ? ein : viele}`;
}

/** Eine Nachkommastelle, mit Komma statt Punkt. */
export function dezimal(value: number): string {
  return value.toFixed(1).replace(".", ",");
}

export function minutesLabel(seconds: number): string {
  const minutes = Math.round(seconds / 60) || 1;
  return minutes === 1 ? "1 Minute" : `${minutes} Minuten`;
}
