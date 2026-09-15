/**
 * Obergrenze fuer die Laenge eines Uebungsgespraechs.
 *
 * Zwei Gruende, und der fachliche ist der wichtigere.
 *
 * **Fachlich:** Ein Gespraech an einem Messestand oder in einer Kaffeeschlange
 * dauert fuenf bis fuenfzehn Wortwechsel. Danach hat man sich verabschiedet
 * oder man sitzt zusammen und fuehrt ein anderes Gespraech. Ein Training, das
 * vierzig Zuege zulaesst, trainiert etwas, das so nicht vorkommt. Wer nach
 * zwanzig Zuegen nicht zum Punkt gekommen ist, hat ein Ergebnis, und das
 * Ergebnis heisst: zu lang gebraucht.
 *
 * **Kosten:** Bei jedem Zug wird der gesamte bisherige Verlauf mitgeschickt.
 * Die Kosten einer Sitzung wachsen deshalb ueberproportional zur Zahl der
 * Zuege, nicht linear. Eine Sitzung mit 40 Zuegen kostet ein Vielfaches von
 * zwei Sitzungen mit je 20. Ohne Grenze ist ein vergessener Tab ein
 * Kostenrisiko (E45).
 */

/** Hoechstzahl eigener Beitraege in einem Gespraech. */
export const MAX_USER_TURNS = 20;

/** Ab hier wird darauf hingewiesen, dass es zu Ende geht. */
export const WARN_FROM_REMAINING = 3;

export type TurnDecision =
  | { allow: true; remaining: number; lastTurn: boolean }
  | { allow: false; reason: string };

/**
 * Darf noch ein Beitrag geschrieben werden?
 *
 * @param userTurns Zahl der eigenen Beitraege VOR diesem
 * @param ended     Ist das Gespraech schon beendet?
 */
export function decideTurn(
  userTurns: number,
  ended: boolean,
  max: number = MAX_USER_TURNS,
): TurnDecision {
  if (ended) {
    return {
      allow: false,
      reason: "Dieses Gespräch ist beendet. Das Feedback steht bereit.",
    };
  }
  if (userTurns >= max) {
    return {
      allow: false,
      reason: `Dieses Gespräch hat die Höchstlänge von ${max} eigenen Beiträgen erreicht.`,
    };
  }
  const remaining = max - userTurns - 1;
  return { allow: true, remaining, lastTurn: remaining === 0 };
}

/** Hinweis fuer den Nutzer, oder nichts, wenn noch reichlich Luft ist. */
export function remainingNotice(remaining: number): string | null {
  if (remaining > WARN_FROM_REMAINING) return null;
  if (remaining <= 0) {
    return "Das war dein letzter Beitrag in diesem Gespräch. Komm zu einem Abschluss.";
  }
  if (remaining === 1) return "Noch ein Beitrag. Zeit, das Gespräch zu schließen.";
  return `Noch ${remaining} Beiträge. Denk an den Abschluss.`;
}
