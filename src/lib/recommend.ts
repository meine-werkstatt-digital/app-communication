/**
 * Auswahl des nächsten Szenarios.
 *
 * Bewusst eine Regel und kein Modellaufruf: für einen Nutzer reichen drei
 * Kriterien, und eine Regel ist nachvollziehbar, kostenlos und testbar
 * (docs/06-trainingsmethodik.md, Abschnitt "Auswahl der nächsten Übung").
 *
 * Reihenfolge:
 *   1. Gibt es eine offene Mission? Dann hat deren Skill Vorrang, in dem
 *      Szenario, das am längsten zurückliegt, noch nie gespielte zuerst.
 *   2. Faellt ein Skill wiederholt auf? Dann dieser, aber in einem anderen
 *      Szenario als zuletzt (Interleaving).
 *   3. Sonst: der Skill mit dem laengsten Abstand seit der letzten Übung
 *      (Spacing).
 * Das zuletzt gespielte Szenario wird nie direkt wiederholt.
 */

export type ScenarioLike = {
  id: string;
  title: string;
  targetSkills: string[];
  difficulty: number;
  hasBusinessGoal: boolean;
};

export type ProgressLike = {
  skillId: string;
  dataPoints: number;
  estimate: number | null;
  updatedAt: Date;
};

export type SessionLike = {
  scenarioId: string;
  targetSkillIds: string[];
  startedAt: Date;
};

export type Recommendation = {
  scenario: ScenarioLike;
  /** Die Fähigkeit, wegen der dieses Szenario gewählt wurde. */
  skillId: string | null;
  /** Warum genau dieses Szenario. Wird dem Nutzer gezeigt. */
  reason: string;
};

/** So viele Gespräche zurück gilt eine Situation als gerade erst gespielt. */
const RECENT_WINDOW = 10;

/** Ab diesem Wert gilt ein Skill als auffaellig. Skala 1 bis 10. */
const WEAK_THRESHOLD = 6;
/** So viele Datenpunkte braucht es, bevor eine Schwaeche behauptet wird. */
const MIN_DATA_POINTS = 2;

export function recommend(input: {
  scenarios: ScenarioLike[];
  progress: ProgressLike[];
  openMissionSkillIds: string[];
  /** Alle bisherigen, neueste zuerst. Sonst hieße lange her "noch nie geübt". */
  recentSessions: SessionLike[];
}): Recommendation | null {
  const { scenarios, progress, openMissionSkillIds, recentSessions } = input;
  if (scenarios.length === 0) return null;

  const lastScenarioId = recentSessions[0]?.scenarioId ?? null;
  const available = scenarios.filter((s) => s.id !== lastScenarioId);
  const pool = available.length > 0 ? available : scenarios;

  // Neueste zuerst: der erste Treffer ist das letzte Mal.
  const lastPlayed = (id: string) =>
    recentSessions.find((s) => s.scenarioId === id)?.startedAt.getTime() ?? -Infinity;

  // 1. Offene Mission
  if (openMissionSkillIds.length > 0) {
    // Eine Mission ist oft tagelang offen. Ginge es nur nach der Stufe, kämen
    // immer dieselben zwei Szenarien im Wechsel (E70).
    const match = pool
      .filter((s) => s.targetSkills.some((skill) => openMissionSkillIds.includes(skill)))
      .sort((a, b) => {
        const [playedA, playedB] = [lastPlayed(a.id), lastPlayed(b.id)];
        return playedA === playedB ? a.difficulty - b.difficulty : playedA - playedB;
      })[0];
    if (match) {
      return {
        scenario: match,
        skillId: match.targetSkills.find((s) => openMissionSkillIds.includes(s)) ?? null,
        reason:
          "Du hast eine offene Mission zu dieser Fähigkeit. Es lohnt sich, sie vorher hier zu üben.",
      };
    }
  }

  // 2. Wiederholt auffaelliger Skill, in einem anderen Szenario als zuletzt
  const weak = progress
    .filter(
      (p) =>
        p.dataPoints >= MIN_DATA_POINTS && p.estimate !== null && p.estimate < WEAK_THRESHOLD,
    )
    .sort((a, b) => (a.estimate as number) - (b.estimate as number));

  for (const candidate of weak) {
    const usedIn = new Set(
      recentSessions
        .slice(0, RECENT_WINDOW)
        .filter((s) => s.targetSkillIds.includes(candidate.skillId))
        .map((s) => s.scenarioId),
    );
    const match = pickEasiest(
      pool,
      (s) => s.targetSkills.includes(candidate.skillId) && !usedIn.has(s.id),
    );
    if (match) {
      return {
        scenario: match,
        skillId: candidate.skillId,
        reason:
          "Diese Fähigkeit ist in mehreren Gesprächen aufgefallen. Hier kommt sie in einer anderen Situation vor, nicht in derselben wie zuletzt.",
      };
    }
  }

  // 3. Laengster Abstand seit der letzten Übung
  const lastPractised = new Map<string, number>();
  for (const session of recentSessions) {
    for (const skill of session.targetSkillIds) {
      const at = session.startedAt.getTime();
      if (!lastPractised.has(skill) || (lastPractised.get(skill) as number) < at) {
        lastPractised.set(skill, at);
      }
    }
  }

  const scored = pool
    .map((s) => ({
      scenario: s,
      /** Nie geübte Skills zählen als unendlich lange her. */
      staleness: Math.min(
        ...s.targetSkills.map((skill) => lastPractised.get(skill) ?? -Infinity),
      ),
    }))
    .sort((a, b) => {
      if (a.staleness !== b.staleness) return a.staleness - b.staleness;
      return a.scenario.difficulty - b.scenario.difficulty;
    });

  const chosen = scored[0];
  if (!chosen) return null;
  return {
    scenario: chosen.scenario,
    skillId:
      chosen.scenario.targetSkills.find(
        (skill) => (lastPractised.get(skill) ?? -Infinity) === chosen.staleness,
      ) ?? null,
    reason:
      chosen.staleness === -Infinity
        ? "Diese Fähigkeiten hast du hier noch nicht geübt."
        : "Diese Fähigkeiten hast du am längsten nicht geübt. Verteilt üben bringt mehr als alles auf einmal.",
  };
}

/** Von den passenden Szenarien das leichteste, damit die Progression nicht springt. */
function pickEasiest(
  scenarios: ScenarioLike[],
  matches: (s: ScenarioLike) => boolean,
): ScenarioLike | null {
  const candidates = scenarios.filter(matches);
  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => a.difficulty - b.difficulty)[0] ?? null;
}
