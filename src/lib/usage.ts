/**
 * Verbrauch zusammenrechnen und lesbar machen.
 *
 * Der Entwickler hat im Nachtrag ausdruecklich verlangt: Kosten messen statt
 * schaetzen. Das geht nur, wenn die gemeldeten Zahlen gespeichert werden, und
 * es nuetzt nur, wenn sie auch jemand sieht (E46).
 *
 * Bewusst ohne Preisangabe. Preise aendern sich haeufiger als dieser Code, und
 * eine veraltete Eurozahl in der App waere schlechter als keine: sie wuerde
 * geglaubt. Gezeigt werden Tokens, umgerechnet wird beim Anbieter.
 */

import { anzahl } from "./labels";

export type UsageRow = { inputTokens: number | null; outputTokens: number | null };

export type UsageSummary = {
  /** Aufrufe, die ueberhaupt eine Zahl gemeldet haben. */
  gemessen: number;
  /** Aufrufe ohne Angabe des Anbieters. */
  ohneAngabe: number;
  input: number;
  output: number;
};

export function summarize(rows: UsageRow[]): UsageSummary {
  let gemessen = 0;
  let ohneAngabe = 0;
  let input = 0;
  let output = 0;

  for (const row of rows) {
    if (row.inputTokens === null && row.outputTokens === null) {
      ohneAngabe += 1;
      continue;
    }
    gemessen += 1;
    input += row.inputTokens ?? 0;
    output += row.outputTokens ?? 0;
  }

  return { gemessen, ohneAngabe, input, output };
}

/** Grosse Zahlen lesbar machen, ohne sie genauer erscheinen zu lassen als sie sind. */
export function formatTokens(n: number): string {
  if (n < 1000) return String(n);
  // Ab hier rundete die Tausenderangabe auf "1000,0 Tausend".
  if (n < 999_950) return `${(n / 1000).toFixed(1).replace(".", ",")} Tausend`;
  return `${(n / 1_000_000).toFixed(2).replace(".", ",")} Millionen`;
}

/**
 * Ein Satz zum Verbrauch, oder die ehrliche Aussage, dass nichts gemessen wurde.
 *
 * Wichtig: "keine Daten" und "null Tokens" sind verschiedene Aussagen und
 * werden verschieden formuliert.
 */
export function describeUsage(s: UsageSummary): string {
  if (s.gemessen === 0 && s.ohneAngabe === 0) {
    return "Noch keine Anfragen an die KI.";
  }
  if (s.gemessen === 0) {
    return `${anzahl(s.ohneAngabe, "Anfrage", "Anfragen")} an die KI, aber der Anbieter hat keinen Verbrauch gemeldet. Was abgerechnet wird, steht beim Anbieter.`;
  }
  const rest =
    s.ohneAngabe > 0
      ? ` Für ${anzahl(s.ohneAngabe, "weitere Anfrage", "weitere Anfragen")} hat der Anbieter nichts gemeldet, das fehlt in dieser Summe.`
      : "";
  return `${anzahl(s.gemessen, "Anfrage", "Anfragen")} an die KI: ${formatTokens(s.input)} Tokens hinein, ${formatTokens(s.output)} hinaus.${rest}`;
}
