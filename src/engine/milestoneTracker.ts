/**
 * Pure milestone tracking engine for the Space Exploration PWA.
 *
 * Defines immutable counters, snapshot interfaces, and pure evaluation helpers.
 * Zero React, zero DOM, no IndexedDB, no Date.now(), no Math.random().
 */

import type { MilestoneCounters } from './gameStateMachine.types';

export type { MilestoneCounters } from './gameStateMachine.types';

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
 * True when a hop's arrival finishes a route of 2+ legs. Evaluate it against the
 * PRE-arrival route: `activeRoute[0]` is the leg being flown and `routeLegsDone`
 * counts legs already completed, so a final leg (length 1) that follows at least
 * one completed leg closes a multi-hop route. Shared by live transit and offline
 * arrival so both paths agree.
 */
export function isMultiHopRouteCompletion(
  activeRoute: readonly string[],
  routeLegsDone: number | undefined
): boolean {
  return activeRoute.length === 1 && (routeLegsDone ?? 0) >= 1;
}

/** Counters that rise by one per discrete event. */
export type MilestoneCountKey =
  'piratesEvadedCount' | 'tradesCompletedCount' | 'safeLandingsCount' | 'frontierEdgesChartedCount';

/** Copy-on-write +1 for one event counter. */
export function bumpMilestone(
  counters: MilestoneCounters,
  key: MilestoneCountKey
): MilestoneCounters {
  return { ...counters, [key]: counters[key] + 1 };
}

/** Copy-on-write arrival bookkeeping: first non-Sol visit and completed multi-hop routes. */
export function recordArrivalMilestones(
  counters: MilestoneCounters,
  toNodeId: string,
  completesMultiHop: boolean
): MilestoneCounters {
  return {
    ...counters,
    visitedNonSolSystem: counters.visitedNonSolSystem || toNodeId !== 'sol',
    multiHopCompleted: counters.multiHopCompleted || completesMultiHop,
  };
}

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
  const newlyUnlocked = rules
    .filter((rule) => !unlockedSet.has(rule.id) && rule.isSatisfied(snapshot))
    .map((rule) => rule.id);

  if (newlyUnlocked.length === 0) {
    return snapshot.unlockedAchievementIds;
  }
  return [...snapshot.unlockedAchievementIds, ...newlyUnlocked];
}
