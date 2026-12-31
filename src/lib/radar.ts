/**
 * Das Fortschritts-Radar: was zuletzt gewachsen ist und welche eine Übung heute
 * am meisten bringt (E50).
 *
 * Alles aus den gespeicherten Bewertungen und Replay-Feldern gerechnet, ohne
 * Modell. Werte erscheinen nicht im sichtbaren Text, und reicht die Datenlage
 * nicht, steht genau das da.
 */
import { istAltesGespraech } from "@/engine/dialog";
import { MIN_FOR_LOW, type ScoredFinding } from "./progress";
import {
  recommend,
  type ProgressLike,
  type Recommendation,
  type ScenarioLike,
  type SessionLike,
} from "./recommend";
import { newAttempt } from "./replay";

export const DEFAULT_WORLD = "networking_business";

/** So viele Punkte (Skala 1 bis 10) über dem früheren Schnitt zählen als Wachstum. */
export const MIN_GROWTH = 1;

/** So viele Gespräche zurück wird nach einem offenen Replay gesucht. */
const REPLAY_WINDOW = 3;

export type Growth =
  | { state: "grown"; skillId: string; sessionId: string; conversations: number }
  /** Genug Daten, aber nichts liegt deutlich über dem früheren Stand. */
  | { state: "flat"; conversations: number }
  | { state: "insufficient"; conversations: number };

/**
 * Vergleicht je Fähigkeit das letzte bewertete Gespräch mit dem Schnitt der
 * Gespräche davor. Ein Gespräch ist, wie im Fortschritt, ein Datenpunkt.
 */
export function strongestGrowth(findings: ScoredFinding[]): Growth {
  const perSkill = new Map<string, Map<string, { scores: number[]; at: number }>>();
  for (const f of findings) {
    if (f.score === null) continue;
    const sessions = perSkill.get(f.skillId) ?? new Map<string, { scores: number[]; at: number }>();
    const entry = sessions.get(f.sessionId) ?? { scores: [], at: 0 };
    entry.scores.push(f.score);
    entry.at = Math.max(entry.at, f.createdAt.getTime());
    sessions.set(f.sessionId, entry);
    perSkill.set(f.skillId, sessions);
  }

  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  let conversations = 0;
  const grown: Array<{ skillId: string; sessionId: string; conversations: number; delta: number; at: number }> = [];

  for (const [skillId, sessions] of perSkill) {
    conversations = Math.max(conversations, sessions.size);
    if (sessions.size < MIN_FOR_LOW) continue;
    const ordered = [...sessions].sort(([, a], [, b]) => a.at - b.at);
    const letztes = ordered.at(-1);
    if (!letztes) continue;
    const [sessionId, latest] = letztes;
    const before = mean(ordered.slice(0, -1).map(([, s]) => mean(s.scores)));
    const delta = mean(latest.scores) - before;
    if (delta >= MIN_GROWTH) {
      grown.push({ skillId, sessionId, conversations: sessions.size, delta, at: latest.at });
    }
  }

  grown.sort((a, b) => b.delta - a.delta || b.at - a.at || a.skillId.localeCompare(b.skillId));
  const best = grown[0];
  if (best) {
    return {
      state: "grown",
      skillId: best.skillId,
      sessionId: best.sessionId,
      conversations: best.conversations,
    };
  }
  return { state: conversations >= MIN_FOR_LOW ? "flat" : "insufficient", conversations };
}

/**
 * Gespräche, in denen etwas gesagt wurde.
 *
 * Wer eine Übung nur öffnet und wieder geht, hat nicht geübt. Beendete
 * Gespräche zählen auch ohne Beiträge: ihr Wortlaut kann schon nach der
 * Aufbewahrungsfrist gelöscht sein. Dasselbe gilt für ein Replay ab dem ersten
 * Beitrag, das noch auf den neuen Satz wartet.
 */
export function practised<
  T extends { id: string; endedAt: Date | null; replayFromTurn: number | null },
>(
  sessions: T[],
  /** Es genügen die noch offenen, beendete zählen ohnehin. */
  sessionIdsWithOwnTurn: Set<string>,
): T[] {
  return sessions.filter(
    (s) => s.endedAt !== null || s.replayFromTurn !== null || sessionIdsWithOwnTurn.has(s.id),
  );
}

export type RadarSession = SessionLike & {
  id: string;
  endedAt: Date | null;
  replayFromTurn: number | null;
  replayOldText: string | null;
};

export type RadarScenario = ScenarioLike & { world: string };

/**
 * Der Vorschlag innerhalb einer Welt. Startseite und Trainingsseite rufen beide
 * hier an, damit sie nie zwei verschiedene Übungen empfehlen.
 */
export function suggestionFor(input: {
  world: string;
  scenarios: RadarScenario[];
  progress: ProgressLike[];
  openMissionSkillIds: string[];
  /** Neueste zuerst. */
  sessions: SessionLike[];
}): Recommendation | null {
  const scenarios = input.scenarios.filter((s) => s.world === input.world);
  const inWorld = new Set(scenarios.map((s) => s.id));
  return recommend({
    scenarios,
    progress: input.progress,
    openMissionSkillIds: input.openMissionSkillIds,
    // Nur Gespräche aus dieser Welt, sonst verschiebt ein Bargespräch die
    // Reihenfolge der Messeszenarien.
    recentSessions: input.sessions.filter((s) => inWorld.has(s.scenarioId)),
  });
}

export type Lever =
  | { kind: "replay"; sessionId: string; scenarioId: string; next: "say" | "finish" }
  | ({ kind: "start" } & Recommendation);

type TurnLike = {
  sessionId: string;
  turnIndex: number;
  speaker: string;
  content: string;
  optionId: string | null;
};

/**
 * Die eine Übung für heute. Ein angefangenes Replay geht vor: die Korrektur an
 * derselben Stelle ist schon halb getan. Sonst entscheidet `recommend`.
 */
export function todaysLever(input: {
  scenarios: RadarScenario[];
  progress: ProgressLike[];
  openMissionSkillIds: string[];
  /** Neueste zuerst. */
  sessions: RadarSession[];
  /** Eigene Beiträge, mindestens die der offenen Gespräche. */
  turns: TurnLike[];
}): Lever | null {
  const turnsOf = (id: string) => input.turns.filter((t) => t.sessionId === id);
  const open = input.sessions
    .slice(0, REPLAY_WINDOW)
    .find(
      (s) =>
        s.replayFromTurn !== null &&
        // Ohne den gemerkten Satz ist der Wortlaut schon gelöscht.
        s.replayOldText !== null &&
        s.endedAt === null &&
        // Freie Gespräche mit der KI von vor E89 lassen sich nicht mehr fortsetzen.
        !istAltesGespraech(turnsOf(s.id)),
    );
  if (open) {
    return {
      kind: "replay",
      sessionId: open.id,
      scenarioId: open.scenarioId,
      next: newAttempt(open.replayFromTurn, turnsOf(open.id)) === null ? "say" : "finish",
    };
  }

  const world =
    input.scenarios.find((s) => s.id === input.sessions[0]?.scenarioId)?.world ?? DEFAULT_WORLD;
  const suggestion = suggestionFor({ ...input, world });
  return suggestion ? { kind: "start", ...suggestion } : null;
}
