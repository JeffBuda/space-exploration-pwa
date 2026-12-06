/**
 * Pure milestone tracker engine tests.
 *
 * All input fixtures are deep-frozen to prove `evaluateNewUnlocks`
 * performs copy-on-write resolution with zero mutation.
 */
import { describe, it, expect } from 'vitest';
import {
  evaluateNewUnlocks,
  type MilestoneSnapshot,
  type AchievementRule,
  INITIAL_MILESTONE_COUNTERS,
  type MilestoneCounters,
} from './milestoneTracker';

// ── Helpers ───────────────────────────────────────────────────────────────────

function deepFreeze<T>(value: T): T {
  Object.freeze(value);
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      const child = (value as Record<string, unknown>)[key];
      if (child && typeof child === 'object' && !Object.isFrozen(child)) {
        deepFreeze(child);
      }
    }
  }
  return value;
}

function createSnapshot(overrides: Partial<MilestoneSnapshot> = {}): MilestoneSnapshot {
  const { milestones: overridesMilestones, ...restOverrides } = overrides;
  const mergedMilestones = overridesMilestones
    ? { ...INITIAL_MILESTONE_COUNTERS, ...overridesMilestones }
    : INITIAL_MILESTONE_COUNTERS;
  return deepFreeze({
    scannedBodyIds: [],
    discoveredElementIds: [],
    currentLocationId: 'sol',
    milestones: mergedMilestones,
    unlockedAchievementIds: [],
    ...restOverrides,
  });
}

const noopRules: readonly AchievementRule[] = [];

// ── evaluateNewUnlocks ────────────────────────────────────────────────────────

describe('evaluateNewUnlocks', () => {
  it('returns original reference when no rules are satisfied', () => {
    const snapshot = createSnapshot({ unlockedAchievementIds: ['existing'] });
    const result = evaluateNewUnlocks(snapshot, noopRules);
    expect(result).toBe(snapshot.unlockedAchievementIds);
  });

  it('returns original reference when no new rules satisfied', () => {
    const snapshot = createSnapshot({ unlockedAchievementIds: ['a', 'b'] });
    const rules: readonly AchievementRule[] = [
      { id: 'a', isSatisfied: () => true },
      { id: 'c', isSatisfied: () => false },
    ];
    const result = evaluateNewUnlocks(snapshot, rules);
    expect(result).toBe(snapshot.unlockedAchievementIds);
  });

  it('appends newly satisfied rules in order', () => {
    const snapshot = createSnapshot({ unlockedAchievementIds: ['a'] });
    const rules: readonly AchievementRule[] = [
      { id: 'a', isSatisfied: () => true },
      { id: 'b', isSatisfied: () => true },
      { id: 'c', isSatisfied: () => false },
      { id: 'd', isSatisfied: () => true },
    ];
    const result = evaluateNewUnlocks(snapshot, rules);
    expect(result).toEqual(['a', 'b', 'd']);
    // Original unchanged
    expect(snapshot.unlockedAchievementIds).toEqual(['a']);
  });

  it('does not duplicate already unlocked achievements', () => {
    const snapshot = createSnapshot({ unlockedAchievementIds: ['a', 'b'] });
    const rules: readonly AchievementRule[] = [
      { id: 'a', isSatisfied: () => true },
      { id: 'b', isSatisfied: () => true },
      { id: 'c', isSatisfied: () => true },
    ];
    const result = evaluateNewUnlocks(snapshot, rules);
    expect(result).toEqual(['a', 'b', 'c']);
  });

  it('does not mutate the input snapshot', () => {
    const snapshot = createSnapshot({
      unlockedAchievementIds: ['a'],
      milestones: { ...INITIAL_MILESTONE_COUNTERS, totalWarpSeconds: 100 },
    });
    const rules: readonly AchievementRule[] = [
      { id: 'b', isSatisfied: () => true },
    ];
    const before = JSON.parse(JSON.stringify(snapshot));
    evaluateNewUnlocks(snapshot, rules);
    expect(snapshot).toEqual(before);
    expect(Object.isFrozen(snapshot.milestones)).toBe(true);
  });

  it('structural sharing: returns same array reference when nothing new unlocked', () => {
    const snapshot = createSnapshot({ unlockedAchievementIds: ['a', 'b'] });
    const rules: readonly AchievementRule[] = [
      { id: 'c', isSatisfied: () => false },
    ];
    const result = evaluateNewUnlocks(snapshot, rules);
    expect(result).toBe(snapshot.unlockedAchievementIds);
  });
});

// ── INITIAL_MILESTONE_COUNTERS ────────────────────────────────────────────────

describe('INITIAL_MILESTONE_COUNTERS', () => {
  it('is deeply frozen', () => {
    expect(Object.isFrozen(INITIAL_MILESTONE_COUNTERS)).toBe(true);
    expect(Object.isFrozen((INITIAL_MILESTONE_COUNTERS as MilestoneCounters))).toBe(true);
  });

  it('has all fields at zero/false', () => {
    expect(INITIAL_MILESTONE_COUNTERS.totalWarpSeconds).toBe(0);
    expect(INITIAL_MILESTONE_COUNTERS.piratesEvadedCount).toBe(0);
    expect(INITIAL_MILESTONE_COUNTERS.tradesCompletedCount).toBe(0);
    expect(INITIAL_MILESTONE_COUNTERS.safeLandingsCount).toBe(0);
    expect(INITIAL_MILESTONE_COUNTERS.frontierEdgesChartedCount).toBe(0);
    expect(INITIAL_MILESTONE_COUNTERS.multiHopCompleted).toBe(false);
    expect(INITIAL_MILESTONE_COUNTERS.minedExoticOrRare).toBe(false);
    expect(INITIAL_MILESTONE_COUNTERS.visitedNonSolSystem).toBe(false);
  });
});
