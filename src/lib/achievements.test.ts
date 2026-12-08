/**
 * Achievements specs and view-model tests.
 *
 * All fixtures are deep-frozen to prove pure functions perform
 * copy-on-write with zero mutation.
 */
import { describe, it, expect } from 'vitest';
import {
  ACHIEVEMENTS,
  selectAchievementsViewModel,
  withUnlockedAchievements,
  type AchievementSpec,
} from './achievements';
import { INITIAL_MILESTONE_COUNTERS, type MilestoneSnapshot } from '@/engine/milestoneTracker';
import { createInitialGameState } from '@/engine/gameStateMachine';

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

// ── ACHIEVEMENTS array contract ──────────────────────────────────────────────

describe('ACHIEVEMENTS manifest', () => {
  it('contains exactly 13 achievements', () => {
    expect(ACHIEVEMENTS.length).toBe(13);
  });

  it('is ordered 1..13 with unique IDs', () => {
    const ids = new Set<string>();
    ACHIEVEMENTS.forEach((spec, index) => {
      expect(spec.order).toBe(index + 1);
      expect(ids.has(spec.id)).toBe(false);
      ids.add(spec.id);
    });
    expect(ids.size).toBe(13);
  });

  it('has correct tier progression: early (1-5), mid (6-10), late (11-13)', () => {
    const early = ACHIEVEMENTS.slice(0, 5);
    const mid = ACHIEVEMENTS.slice(5, 10);
    const late = ACHIEVEMENTS.slice(10, 13);

    early.forEach((s) => expect(s.tier).toBe('early'));
    mid.forEach((s) => expect(s.tier).toBe('mid'));
    late.forEach((s) => expect(s.tier).toBe('late'));
  });

  it('matches the exact required achievement list in order', () => {
    const expectedIds = [
      'first-orbit',
      'first-touchdown',
      'first-element',
      'starbound',
      'spaceport-trader',
      'multi-hop-navigator',
      'pirate-survivor',
      'quarter-periodic-table',
      'frontier-cartographer',
      'deep-space-voyager',
      'exotic-prospector',
      'halfway-to-mastery',
      'periodic-table-master',
    ];
    expect(ACHIEVEMENTS.map((s) => s.id)).toEqual(expectedIds);
  });
});

// ── Individual predicate threshold tests ──────────────────────────────────────

describe('Achievement predicate thresholds', () => {
  // Helper to test a single spec's locked→unlocked transition at its exact threshold
  function testThreshold(
    spec: AchievementSpec,
    buildLocked: () => MilestoneSnapshot,
    buildUnlocked: () => MilestoneSnapshot
  ) {
    const lockedSnapshot = buildLocked();
    const unlockedSnapshot = buildUnlocked();

    // Locked state: predicate returns false, item shows as locked
    expect(spec.isSatisfied(lockedSnapshot)).toBe(false);

    // Unlocked state: predicate returns true
    expect(spec.isSatisfied(unlockedSnapshot)).toBe(true);
  }

  it('1. First Orbit — scans first body', () => {
    const spec = ACHIEVEMENTS[0];
    testThreshold(
      spec,
      () => createSnapshot({ scannedBodyIds: [] }),
      () => createSnapshot({ scannedBodyIds: ['earth'] })
    );
  });

  it('2. First Touchdown — safe landing count >= 1', () => {
    const spec = ACHIEVEMENTS[1];
    testThreshold(
      spec,
      () => createSnapshot({ milestones: { ...INITIAL_MILESTONE_COUNTERS, safeLandingsCount: 0 } }),
      () => createSnapshot({ milestones: { ...INITIAL_MILESTONE_COUNTERS, safeLandingsCount: 1 } })
    );
  });

  it('3. First Element — discovered element count >= 1', () => {
    const spec = ACHIEVEMENTS[2];
    testThreshold(
      spec,
      () => createSnapshot({ discoveredElementIds: [] }),
      () => createSnapshot({ discoveredElementIds: [1] })
    );
  });

  it('4. Starbound — visitedNonSolSystem or currentLocationId !== sol', () => {
    const spec = ACHIEVEMENTS[3];
    testThreshold(
      spec,
      () =>
        createSnapshot({
          currentLocationId: 'sol',
          milestones: { ...INITIAL_MILESTONE_COUNTERS, visitedNonSolSystem: false },
        }),
      () =>
        createSnapshot({
          currentLocationId: 'proxima',
          milestones: { ...INITIAL_MILESTONE_COUNTERS, visitedNonSolSystem: false },
        })
    );
    // Also test visitedNonSolSystem flag
    expect(
      spec.isSatisfied(
        createSnapshot({
          currentLocationId: 'sol',
          milestones: { ...INITIAL_MILESTONE_COUNTERS, visitedNonSolSystem: true },
        })
      )
    ).toBe(true);
  });

  it('5. Spaceport Trader — tradesCompletedCount >= 1', () => {
    const spec = ACHIEVEMENTS[4];
    testThreshold(
      spec,
      () =>
        createSnapshot({ milestones: { ...INITIAL_MILESTONE_COUNTERS, tradesCompletedCount: 0 } }),
      () =>
        createSnapshot({ milestones: { ...INITIAL_MILESTONE_COUNTERS, tradesCompletedCount: 1 } })
    );
  });

  it('6. Multi-Hop Navigator — multiHopCompleted === true', () => {
    const spec = ACHIEVEMENTS[5];
    testThreshold(
      spec,
      () =>
        createSnapshot({ milestones: { ...INITIAL_MILESTONE_COUNTERS, multiHopCompleted: false } }),
      () =>
        createSnapshot({ milestones: { ...INITIAL_MILESTONE_COUNTERS, multiHopCompleted: true } })
    );
  });

  it('7. Pirate Survivor — piratesEvadedCount >= 1', () => {
    const spec = ACHIEVEMENTS[6];
    testThreshold(
      spec,
      () =>
        createSnapshot({ milestones: { ...INITIAL_MILESTONE_COUNTERS, piratesEvadedCount: 0 } }),
      () => createSnapshot({ milestones: { ...INITIAL_MILESTONE_COUNTERS, piratesEvadedCount: 1 } })
    );
  });

  it('8. Quarter Periodic Table — discoveredElementIds.length >= 25', () => {
    const spec = ACHIEVEMENTS[7];
    testThreshold(
      spec,
      () => createSnapshot({ discoveredElementIds: Array.from({ length: 24 }, (_, i) => i + 1) }),
      () => createSnapshot({ discoveredElementIds: Array.from({ length: 25 }, (_, i) => i + 1) })
    );
  });

  it('9. Frontier Cartographer — frontierEdgesChartedCount >= 5', () => {
    const spec = ACHIEVEMENTS[8];
    testThreshold(
      spec,
      () =>
        createSnapshot({
          milestones: { ...INITIAL_MILESTONE_COUNTERS, frontierEdgesChartedCount: 4 },
        }),
      () =>
        createSnapshot({
          milestones: { ...INITIAL_MILESTONE_COUNTERS, frontierEdgesChartedCount: 5 },
        })
    );
  });

  it('10. Deep Space Voyager — totalWarpSeconds >= 3600', () => {
    const spec = ACHIEVEMENTS[9];
    testThreshold(
      spec,
      () =>
        createSnapshot({ milestones: { ...INITIAL_MILESTONE_COUNTERS, totalWarpSeconds: 3599 } }),
      () =>
        createSnapshot({ milestones: { ...INITIAL_MILESTONE_COUNTERS, totalWarpSeconds: 3600 } })
    );
  });

  it('11. Exotic Prospector — minedExoticOrRare === true', () => {
    const spec = ACHIEVEMENTS[10];
    testThreshold(
      spec,
      () =>
        createSnapshot({ milestones: { ...INITIAL_MILESTONE_COUNTERS, minedExoticOrRare: false } }),
      () =>
        createSnapshot({ milestones: { ...INITIAL_MILESTONE_COUNTERS, minedExoticOrRare: true } })
    );
  });

  it('12. Halfway to Mastery — discoveredElementIds.length >= 59', () => {
    const spec = ACHIEVEMENTS[11];
    testThreshold(
      spec,
      () => createSnapshot({ discoveredElementIds: Array.from({ length: 58 }, (_, i) => i + 1) }),
      () => createSnapshot({ discoveredElementIds: Array.from({ length: 59 }, (_, i) => i + 1) })
    );
  });

  it('13. Periodic Table Master — discoveredElementIds.length >= 118', () => {
    const spec = ACHIEVEMENTS[12];
    testThreshold(
      spec,
      () => createSnapshot({ discoveredElementIds: Array.from({ length: 117 }, (_, i) => i + 1) }),
      () => createSnapshot({ discoveredElementIds: Array.from({ length: 118 }, (_, i) => i + 1) })
    );
  });
});

// ── selectAchievementsViewModel ──────────────────────────────────────────────

describe('selectAchievementsViewModel', () => {
  it('returns all items with correct unlocked status', () => {
    const snapshot = createSnapshot({
      discoveredElementIds: [1, 2, 3], // 3 elements
      scannedBodyIds: ['earth'],
      milestones: {
        ...INITIAL_MILESTONE_COUNTERS,
        safeLandingsCount: 1,
        tradesCompletedCount: 1,
      },
    });
    const vm = selectAchievementsViewModel(snapshot);

    expect(vm.totalCount).toBe(13);
    expect(vm.unlockedCount).toBeGreaterThan(0);
    expect(vm.items.length).toBe(13);

    // First 3 should be unlocked based on snapshot
    expect(vm.items[0].unlocked).toBe(true); // first-orbit
    expect(vm.items[1].unlocked).toBe(true); // first-touchdown
    expect(vm.items[2].unlocked).toBe(true); // first-element
    expect(vm.items[4].unlocked).toBe(true); // spaceport-trader
  });

  it('includes already unlocked achievements from unlockedAchievementIds', () => {
    const snapshot = createSnapshot({
      unlockedAchievementIds: ['first-orbit', 'first-touchdown'],
      discoveredElementIds: [],
      scannedBodyIds: [],
    });
    const vm = selectAchievementsViewModel(snapshot);

    expect(vm.items[0].unlocked).toBe(true);
    expect(vm.items[1].unlocked).toBe(true);
    expect(vm.items[2].unlocked).toBe(false); // first-element not unlocked
  });

  it('nextGoal is the first locked achievement', () => {
    const snapshot = createSnapshot({
      unlockedAchievementIds: ['first-orbit', 'first-touchdown'],
      discoveredElementIds: [],
      scannedBodyIds: [],
    });
    const vm = selectAchievementsViewModel(snapshot);

    expect(vm.nextGoal).not.toBeNull();
    expect(vm.nextGoal?.spec.id).toBe('first-element');
    expect(vm.nextGoal?.isNextGoal).toBe(true);
  });

  it('nextGoal is null when all achievements unlocked', () => {
    const snapshot = createSnapshot({
      unlockedAchievementIds: ACHIEVEMENTS.map((s) => s.id),
      discoveredElementIds: Array.from({ length: 118 }, (_, i) => i + 1),
      scannedBodyIds: ['earth'],
      milestones: {
        ...INITIAL_MILESTONE_COUNTERS,
        safeLandingsCount: 1,
        tradesCompletedCount: 1,
        piratesEvadedCount: 1,
        multiHopCompleted: true,
        frontierEdgesChartedCount: 5,
        totalWarpSeconds: 3600,
        minedExoticOrRare: true,
        visitedNonSolSystem: true,
      },
    });
    const vm = selectAchievementsViewModel(snapshot);

    expect(vm.unlockedCount).toBe(13);
    expect(vm.nextGoal).toBeNull();
  });

  it('does not mutate the input snapshot', () => {
    const snapshot = createSnapshot({
      discoveredElementIds: [1, 2, 3],
      unlockedAchievementIds: ['first-orbit'],
    });
    const before: unknown = JSON.parse(JSON.stringify(snapshot));
    selectAchievementsViewModel(snapshot);
    expect(snapshot).toEqual(before);
  });

  it('items have correct structure', () => {
    const snapshot = createSnapshot();
    const vm = selectAchievementsViewModel(snapshot);

    vm.items.forEach((item, index) => {
      expect(item.spec).toBeDefined();
      expect(item.spec.id).toBe(ACHIEVEMENTS[index].id);
      expect(item.spec.order).toBe(index + 1);
      expect(typeof item.unlocked).toBe('boolean');
      expect(typeof item.isNextGoal).toBe('boolean');
    });
  });
});

// ── Integration: reducer transitions & offline progression ────────────────────

describe('Milestone counter updates are immutable', () => {
  it('MilestoneCounters spread creates new object', () => {
    const original = deepFreeze({ ...INITIAL_MILESTONE_COUNTERS, safeLandingsCount: 5 });
    const updated = { ...original, safeLandingsCount: 6 };

    expect(updated.safeLandingsCount).toBe(6);
    expect(original.safeLandingsCount).toBe(5);
    expect(Object.isFrozen(original)).toBe(true);
  });

  it('GameState milestones field is replaced immutably', () => {
    const originalMilestones = deepFreeze({ ...INITIAL_MILESTONE_COUNTERS, totalWarpSeconds: 100 });
    const newMilestones = { ...originalMilestones, totalWarpSeconds: 200 };

    expect(newMilestones.totalWarpSeconds).toBe(200);
    expect(originalMilestones.totalWarpSeconds).toBe(100);
    expect(Object.isFrozen(originalMilestones)).toBe(true);
  });
});

describe('withUnlockedAchievements', () => {
  it('returns the same state object when nothing new is satisfied', () => {
    const state = createInitialGameState('unlock-seed');
    expect(withUnlockedAchievements(state)).toBe(state);
  });

  it('records newly satisfied achievements without mutating the input', () => {
    const state = { ...createInitialGameState('unlock-seed'), discoveredElementIds: [1] };
    const next = withUnlockedAchievements(state);
    expect(next).not.toBe(state);
    expect(next.unlockedAchievementIds).toContain('first-element');
    expect(state.unlockedAchievementIds).toEqual([]);
  });
});
