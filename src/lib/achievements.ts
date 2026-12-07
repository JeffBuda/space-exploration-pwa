/**
 * Single ordered source of truth for all achievements + pure view selectors.
 *
 * This module imports from src/engine/milestoneTracker (pure engine layer)
 * but src/engine/ never imports from src/lib/ — dependency flows one way.
 */
import {
  evaluateNewUnlocks,
  type AchievementRule,
  type MilestoneSnapshot,
} from '@/engine/milestoneTracker';
import type { GameState } from '@/engine/gameStateMachine.types';

/** Difficulty tier for presentation grouping (early → mid → late). */
export type AchievementTier = 'early' | 'mid' | 'late';

/**
 * Full achievement specification extending the engine rule with display metadata.
 * The `order` field is 1-based and matches the exact ascending difficulty order.
 */
export interface AchievementSpec extends AchievementRule {
  readonly order: number;
  readonly title: string;
  readonly goalDescription: string;
  readonly tier: AchievementTier;
}

/** View-model item for rendering in the Achievements tab. */
export interface AchievementViewItem {
  readonly spec: AchievementSpec;
  readonly unlocked: boolean;
  /** True if this is the next locked achievement the player should aim for. */
  readonly isNextGoal: boolean;
}

/** Aggregated view-model for the Achievements drawer tab. */
export interface AchievementsViewModel {
  readonly items: readonly AchievementViewItem[];
  readonly unlockedCount: number;
  readonly totalCount: number;
  /** The first locked achievement (next goal), or null if all unlocked. */
  readonly nextGoal: AchievementViewItem | null;
}

/**
 * All 13 achievements in exact ascending difficulty order (1..13).
 * Each rule is a pure predicate on MilestoneSnapshot.
 * Keep this array frozen to prevent accidental mutation.
 */
export const ACHIEVEMENTS: readonly AchievementSpec[] = Object.freeze([
  // ── Early (1–5) ──────────────────────────────────────────────────────────────
  {
    order: 1,
    id: 'first-orbit',
    title: 'First Orbit',
    goalDescription: 'Scan your first planet or moon.',
    tier: 'early',
    isSatisfied: (s: MilestoneSnapshot) => s.scannedBodyIds.length >= 1,
  },
  {
    order: 2,
    id: 'first-touchdown',
    title: 'First Touchdown',
    goalDescription: 'Land safely on a moon or planet.',
    tier: 'early',
    isSatisfied: (s: MilestoneSnapshot) => s.milestones.safeLandingsCount >= 1,
  },
  {
    order: 3,
    id: 'first-element',
    title: 'First Element',
    goalDescription: 'Mine or discover your first Periodic Table element.',
    tier: 'early',
    isSatisfied: (s: MilestoneSnapshot) => s.discoveredElementIds.length >= 1,
  },
  {
    order: 4,
    id: 'starbound',
    title: 'Starbound',
    goalDescription: 'Travel to your first new star system outside Sol.',
    tier: 'early',
    isSatisfied: (s: MilestoneSnapshot) =>
      s.milestones.visitedNonSolSystem || s.currentLocationId !== 'sol',
  },
  {
    order: 5,
    id: 'spaceport-trader',
    title: 'Spaceport Trader',
    goalDescription: 'Buy or sell an element at a Spaceport Market.',
    tier: 'early',
    isSatisfied: (s: MilestoneSnapshot) => s.milestones.tradesCompletedCount >= 1,
  },
  // ── Mid (6–10) ───────────────────────────────────────────────────────────────
  {
    order: 6,
    id: 'multi-hop-navigator',
    title: 'Multi-Hop Navigator',
    goalDescription: 'Complete a multi-hop route of 2 or more jumps.',
    tier: 'mid',
    isSatisfied: (s: MilestoneSnapshot) => s.milestones.multiHopCompleted,
  },
  {
    order: 7,
    id: 'pirate-survivor',
    title: 'Pirate Survivor',
    goalDescription: 'Evade a mid-transit pirate ambush without losing cargo.',
    tier: 'mid',
    isSatisfied: (s: MilestoneSnapshot) => s.milestones.piratesEvadedCount >= 1,
  },
  {
    order: 8,
    id: 'quarter-periodic-table',
    title: 'Quarter Periodic Table',
    goalDescription: 'Discover 25 unique Periodic Table elements in your Codex.',
    tier: 'mid',
    isSatisfied: (s: MilestoneSnapshot) => s.discoveredElementIds.length >= 25,
  },
  {
    order: 9,
    id: 'frontier-cartographer',
    title: 'Frontier Cartographer',
    goalDescription: 'Chart 5 frontier star edges (5 EN each).',
    tier: 'mid',
    isSatisfied: (s: MilestoneSnapshot) => s.milestones.frontierEdgesChartedCount >= 5,
  },
  {
    order: 10,
    id: 'deep-space-voyager',
    title: 'Deep Space Voyager',
    goalDescription: 'Accumulate 1 hour (3,600 seconds) of total warp travel time.',
    tier: 'mid',
    isSatisfied: (s: MilestoneSnapshot) => s.milestones.totalWarpSeconds >= 3_600,
  },
  // ── Late (11–13) ─────────────────────────────────────────────────────────────
  {
    order: 11,
    id: 'exotic-prospector',
    title: 'Exotic Prospector',
    goalDescription: 'Mine a Rare or Exotic Periodic Table element.',
    tier: 'late',
    isSatisfied: (s: MilestoneSnapshot) => s.milestones.minedExoticOrRare,
  },
  {
    order: 12,
    id: 'halfway-to-mastery',
    title: 'Halfway to Mastery',
    goalDescription: 'Discover 59 unique Periodic Table elements in your Codex.',
    tier: 'late',
    isSatisfied: (s: MilestoneSnapshot) => s.discoveredElementIds.length >= 59,
  },
  {
    order: 13,
    id: 'periodic-table-master',
    title: 'Periodic Table Master',
    goalDescription: 'Discover all 118 Periodic Table elements in your Codex.',
    tier: 'late',
    isSatisfied: (s: MilestoneSnapshot) => s.discoveredElementIds.length >= 118,
  },
] as const);

/** Type guard: ensure ACHIEVEMENTS is ordered 1..13 with unique IDs (compile-time via test). */

/**
 * Builds the complete AchievementsViewModel from a milestone snapshot.
 * Pure function — no side effects, no React, no DOM.
 *
 * @param snapshot - Current milestone snapshot.
 * @param specs - Achievement specs to evaluate (defaults to ACHIEVEMENTS).
 * @returns View-model with items, counts, and next goal.
 */
/** The achievement-relevant slice of a GameState. */
export function toMilestoneSnapshot(state: GameState): MilestoneSnapshot {
  return {
    scannedBodyIds: state.scannedBodyIds,
    discoveredElementIds: state.discoveredElementIds,
    currentLocationId: state.currentLocationId,
    milestones: state.milestones,
    unlockedAchievementIds: state.unlockedAchievementIds,
  };
}

/**
 * Unlock every achievement the state now satisfies. Copy-on-write: returns the
 * same state object when nothing new unlocked, so callers can compare references.
 */
export function withUnlockedAchievements(
  state: GameState,
  rules: readonly AchievementRule[] = ACHIEVEMENTS
): GameState {
  const unlocked = evaluateNewUnlocks(toMilestoneSnapshot(state), rules);
  return unlocked === state.unlockedAchievementIds
    ? state
    : { ...state, unlockedAchievementIds: unlocked };
}

export function selectAchievementsViewModel(
  snapshot: MilestoneSnapshot,
  specs: readonly AchievementSpec[] = ACHIEVEMENTS
): AchievementsViewModel {
  const unlockedSet = new Set(snapshot.unlockedAchievementIds);
  let nextGoal: AchievementViewItem | null = null;

  const items = specs.map((spec) => {
    const unlocked = unlockedSet.has(spec.id) || spec.isSatisfied(snapshot);
    const isNextGoal = !unlocked && nextGoal === null;
    const item: AchievementViewItem = {
      spec,
      unlocked,
      isNextGoal,
    };
    if (isNextGoal) {
      nextGoal = item;
    }
    return item;
  });

  const unlockedCount = items.filter((i) => i.unlocked).length;

  return {
    items,
    unlockedCount,
    totalCount: specs.length,
    nextGoal,
  };
}
