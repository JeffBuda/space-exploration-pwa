/**
 * Pure milestone tracking engine for the Space Exploration PWA.
 *
 * Defines immutable counters, snapshot interfaces, and pure evaluation helpers.
 * Zero React, zero DOM, no IndexedDB, no Date.now(), no Math.random().
 */

/**
 * Immutable milestone counters that track progression across sessions.
 * All fields are numbers or booleans — no nested objects.
 */
export interface MilestoneCounters {
  /** Total accumulated warp travel time in seconds. */
  readonly totalWarpSeconds: number;
  /** Number of pirate ambushes successfully evaded without cargo loss. */
  readonly piratesEvadedCount: number;
  /** Number of completed buy/sell trades at a Spaceport Market. */
  readonly tradesCompletedCount: number;
  /** Number of successful safe landings on moons or planets. */
  readonly safeLandingsCount: number;
  /** Number of frontier edges charted (5 EN each). */
  readonly frontierEdgesChartedCount: number;
  /** Whether the player has completed a multi-hop route of 2+ legs. */
  readonly multiHopCompleted: boolean;
  /** Whether the player has mined a Rare or Exotic (epic/legendary) element. */
  readonly minedExoticOrRare: boolean;
  /** Whether the player has visited any star system other than Sol. */
  readonly visitedNonSolSystem: boolean;
}

/** Frozen initial milestone counters — all zero/false. */
export const INITIAL_MILESTONE_COUNTERS: MilestoneCounters = Object.freeze({
  totalWarpSeconds: 0,
  piratesEvadedCount: 0,
  tradesCompletedCount: 0,
  safeLandingsCount: 0,
  frontierEdgesChartedCount: 0,
  multiHopCompleted: false,
  minedExoticOrRare: false,
  visitedNonSolSystem: false,
});

/**
 * Snapshot of all data needed to evaluate achievement unlock conditions.
 * This is the single input to `evaluateNewUnlocks` and `selectAchievementsViewModel`.
 */
export interface MilestoneSnapshot {
  /** IDs of celestial bodies that have been scanned at least once. */
  readonly scannedBodyIds: readonly string[];
  /** Atomic numbers of elements discovered (in codex or cargo). */
  readonly discoveredElementIds: readonly number[];
  /** Current star system location ID (e.g., 'sol', 'proxima'). */
  readonly currentLocationId: string;
  /** Current milestone counters. */
  readonly milestones: MilestoneCounters;
  /** Achievement IDs that have already been unlocked. */
  readonly unlockedAchievementIds: readonly string[];
}

/**
 * Rule predicate for a single achievement.
 * Pure function: given a snapshot, returns true if the condition is satisfied.
 */
export interface AchievementRule {
  readonly id: string;
  readonly isSatisfied: (snapshot: MilestoneSnapshot) => boolean;
}

/**
 * Evaluates which achievement rules are newly satisfied since the last check.
 *
 * @param snapshot - Current milestone snapshot including previously unlocked IDs.
 * @param rules - Ordered list of all achievement rules to evaluate.
 * @returns Array of newly unlocked achievement IDs (empty if none), or the original
 *          `snapshot.unlockedAchievementIds` reference if unchanged (structural sharing).
 */
export function evaluateNewUnlocks(
  snapshot: MilestoneSnapshot,
  rules: readonly AchievementRule[]
): readonly string[] {
  const unlockedSet = new Set(snapshot.unlockedAchievementIds);
  const newlyUnlocked: string[] = [];

  for (const rule of rules) {
    if (!unlockedSet.has(rule.id) && rule.isSatisfied(snapshot)) {
      newlyUnlocked.push(rule.id);
      unlockedSet.add(rule.id);
    }
  }

  if (newlyUnlocked.length === 0) {
    return snapshot.unlockedAchievementIds;
  }
  return [...snapshot.unlockedAchievementIds, ...newlyUnlocked];
}
