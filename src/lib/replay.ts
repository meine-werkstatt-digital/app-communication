/**
 * Wo steht die Replay-Lernschleife: neu sagen, neu auswerten, vergleichen.
 *
 * Alles aus den Daten abgeleitet, ohne Modell.
 */
export type ReplayStage = "say" | "evaluate" | "compare";

type TurnLike = { turnIndex: number; speaker: string; content: string };

/** Der neue eigene Satz an der Replay-Stelle, oder null ohne eigenen Versuch. */
export function newAttempt(replayFromTurn: number | null, turns: TurnLike[]): string | null {
  if (replayFromTurn === null) return null;
  return (
    turns.find((t) => t.speaker === "user" && t.turnIndex === replayFromTurn)?.content ?? null
  );
}

export function replayStage(
  replayFromTurn: number | null,
  turns: TurnLike[],
  evaluated: boolean,
): ReplayStage | null {
  if (replayFromTurn === null) return null;
  if (evaluated) return "compare";
  return newAttempt(replayFromTurn, turns) === null ? "say" : "evaluate";
}

/**
 * Beispielsätze erst nach dem eigenen Versuch (E11): wer den Satz vorher sieht,
 * spricht ihn nach, statt ihn selbst zu bilden.
 *
 * Ausnahme: Hat die Bewertung nirgends eine Replay-Stelle, gibt es keinen
 * Versuch, den ein Beispiel vorwegnehmen könnte.
 */
export function showAlternative(
  replayFromTurn: number | null,
  turns: TurnLike[],
  findings: Array<{ replayFromTurn: number | null }>,
): boolean {
  if (newAttempt(replayFromTurn, turns) !== null) return true;
  return findings.every((f) => f.replayFromTurn === null);
}
