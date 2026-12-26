/**
 * Wo steht die Replay-Lernschleife: neu antworten, zu Ende führen, vergleichen.
 *
 * Alles aus den Daten abgeleitet.
 */
export type ReplayStage = "say" | "finish" | "compare";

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
  ended: boolean,
): ReplayStage | null {
  if (replayFromTurn === null) return null;
  if (ended) return "compare";
  return newAttempt(replayFromTurn, turns) === null ? "say" : "finish";
}
