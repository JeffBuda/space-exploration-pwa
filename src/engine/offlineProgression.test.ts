/**
 * Pure deterministic offline delta engine tests.
 *
 * All input `GameState` fixtures are deep-frozen to prove `resolveOfflineProgression`
 * performs copy-on-write resolution with zero mutation. Timestamps are passed in
 * explicitly — no `Date.now()` anywhere in this file.
 */
import { describe, it, expect } from 'vitest';
import { createInitialGameState, type GameState } from './gameStateMachine';
import {
  resolveOfflineProgression,
  formatElapsedDuration,
  OFFLINE_WELCOME_BACK_THRESHOLD_MS,
  type OfflineResolution,
} from './offlineProgression';
import { gameReducer } from '@/game/gameReducer';
import { SAVED_COURSE_SLOT_ID } from './constants';
import { getDirectNeighborIds } from './starMapDiscovery';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`test setup: missing ${what}`);
  return value;
}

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

function freshState(overrides: Partial<GameState> = {}): GameState {
  return deepFreeze({
    ...createInitialGameState('offline-test-seed'),
    ...overrides,
  });
}

function hop(
  fromNodeId: string,
  toNodeId: string,
  remainingSeconds: number,
  energyCost = 5
): NonNullable<GameState['activeHop']> {
  return { fromNodeId, toNodeId, remainingSeconds, energyCost };
}

const NOW_MS = 1_700_000_000_000;
const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000; // 28,800s

function resolve(
  state: GameState,
  lastSavedMs: number,
  destinationHasSpaceport = false
): OfflineResolution {
  return resolveOfflineProgression(state, NOW_MS, lastSavedMs, destinationHasSpaceport);
}

// ── formatElapsedDuration ─────────────────────────────────────────────────────

describe('formatElapsedDuration', () => {
  it('formats zero as 00:00:00:00', () => {
    expect(formatElapsedDuration(0)).toBe('00:00:00:00');
  });
  it('formats 42 minutes as 00:00:42:00', () => {
    expect(formatElapsedDuration(42 * 60)).toBe('00:00:42:00');
  });
  it('formats 8 hours as 00:08:00:00', () => {
    expect(formatElapsedDuration(8 * 60 * 60)).toBe('00:08:00:00');
  });
  it('formats multi-day durations with days', () => {
    expect(formatElapsedDuration(90_061)).toBe('01:01:01:01'); // 1d 1h 1m 1s
    expect(formatElapsedDuration(100 * 86400 + 37)).toBe('100:00:00:37');
  });
});

// ── Contract expiry while offline ─────────────────────────────────────────────

describe('offline contract timers', () => {
  const contract = (remainingSeconds: number | null, id = 'job-sol-0') => ({
    id,
    kind: 'element_supply' as const,
    distanceTier: 'local' as const,
    deadlineBucket: 'sprint' as const,
    elementSymbol: 'Fe',
    elementQuantity: 4,
    originSystemId: 'sol',
    destinationSystemId: 'sys-001',
    hopCount: 1,
    timeLimitSeconds: 600,
    bidCredits: 300,
    depositCredits: 75,
    acceptedAtElapsedSeconds: 0,
    remainingSeconds,
  });
  const SIXTY_FIVE_S = 65_000;

  it('counts contract timers down across the offline stretch', () => {
    const state = freshState({ gamePhase: 'STAR_SYSTEM_HUB', activeContracts: [contract(600)] });
    const r = resolve(state, NOW_MS - SIXTY_FIVE_S);
    expect(r.state.activeContracts[0].remainingSeconds).toBe(535);
    expect(r.state.elapsedSeconds).toBe(65);
    expect(r.summary.expiredContracts).toBeUndefined();
  });

  it('expires a contract that ran out offline: frees the slot, notice + summary', () => {
    const state = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      activeContracts: [contract(30, 'job-sol-0'), contract(900, 'job-sol-1')],
    });
    const r = resolve(state, NOW_MS - SIXTY_FIVE_S);
    expect(r.showWelcomeBack).toBe(true);
    expect(r.state.activeContracts.map((c) => c.id)).toEqual(['job-sol-1']);
    expect(r.state.credits).toBe(state.credits);
    expect(r.summary.expiredContracts).toEqual([
      expect.objectContaining({
        id: 'job-sol-0',
        title: '4 Fe',
        depositCredits: 75,
        bidCredits: 300,
        expiredAtTick: 65,
      }),
    ]);
    expect(r.state.recentExpiredContracts).toEqual(r.summary.expiredContracts);
  });

  it('leaves a No-deadline contract untouched through a month away, expiring only timed ones', () => {
    const state = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      activeContracts: [contract(null, 'job-sol-0'), contract(900, 'job-sol-1')],
    });
    const r = resolve(state, NOW_MS - 30 * 86_400_000);
    expect(r.state.activeContracts.map((c) => c.id)).toEqual(['job-sol-0']);
    expect(r.state.activeContracts[0].remainingSeconds).toBeNull();
    expect(r.summary.expiredContracts?.map((n) => n.id)).toEqual(['job-sol-1']);
  });

  it('also expires contracts while a transit is resolved offline', () => {
    const state = freshState({
      gamePhase: 'IN_TRANSIT',
      activeHop: hop('sol', 'sys-001', 10),
      activeRoute: ['sys-001'],
      activeContracts: [contract(20)],
    });
    const r = resolve(state, NOW_MS - SIXTY_FIVE_S);
    expect(r.summary.arrivedAt).toBe('sys-001');
    expect(r.summary.expiredContracts).toHaveLength(1);
  });

  it('leaves a fresh run (no saved timestamp) untouched', () => {
    const state = freshState({ activeContracts: [contract(30)] });
    const r = resolve(state, 0);
    expect(r.state.activeContracts).toEqual(state.activeContracts);
    expect(r.state.elapsedSeconds).toBe(0);
  });
});

// ── Threshold ─────────────────────────────────────────────────────────────────

describe('WelcomeBackModal threshold', () => {
  it('fresh run (no saved timestamp) shows nothing and resolves to zero', () => {
    const state = freshState();
    const result = resolveOfflineProgression(state, NOW_MS, 0);
    expect(result.showWelcomeBack).toBe(false);
    expect(result.elapsedMs).toBe(0);
    expect(result.elapsedSeconds).toBe(0);
    expect(result.state).toBe(state);
  });

  it('60 seconds offline (60_000ms) does not trigger the modal', () => {
    const state = freshState();
    const result = resolve(state, NOW_MS - OFFLINE_WELCOME_BACK_THRESHOLD_MS);
    expect(result.showWelcomeBack).toBe(false);
    expect(result.elapsedMs).toBe(OFFLINE_WELCOME_BACK_THRESHOLD_MS);
  });

  it('60 seconds and 1ms offline triggers the modal', () => {
    const state = freshState();
    const result = resolve(state, NOW_MS - OFFLINE_WELCOME_BACK_THRESHOLD_MS - 1);
    expect(result.showWelcomeBack).toBe(true);
  });
});

describe('offline arrival loads the saved course into an empty chart', () => {
  const world = createInitialGameState('test-seed');
  const neighboursOf = (id: string) => getDirectNeighborIds(id, world.universeEdges);
  const NA = must(
    neighboursOf('sol').find((id) => neighboursOf(id).some((n) => n !== 'sol')),
    'Sol neighbour with a further neighbour'
  );
  const NB = must(
    neighboursOf(NA).find((n) => n !== 'sol'),
    'non-Sol neighbour of NA'
  );

  it('loads a saved course that continues from the system the leg completes at', () => {
    const state = deepFreeze<GameState>({
      ...world,
      gamePhase: 'IN_TRANSIT',
      currentLocationId: 'sol',
      activeHop: hop('sol', NA, 60),
      activeRoute: [],
      revealedNodeIds: [...new Set([...world.revealedNodeIds, NA, NB])],
      scannedSystemIds: [...new Set([...world.scannedSystemIds, NA])],
      routeSlots: { [SAVED_COURSE_SLOT_ID]: [NB] },
    });
    const resolved = resolve(state, NOW_MS - EIGHT_HOURS_MS);
    expect(resolved.state.currentLocationId).toBe(NA);
    expect(resolved.state.activeRoute).toEqual([NB]);
  });

  it('does not plot the lane just flown back when the leg finishes the saved course', () => {
    const state = deepFreeze<GameState>({
      ...world,
      gamePhase: 'IN_TRANSIT',
      currentLocationId: NA,
      activeHop: hop(NA, NB, 60),
      activeRoute: [],
      revealedNodeIds: [...new Set([...world.revealedNodeIds, NA, NB])],
      scannedSystemIds: [...new Set([...world.scannedSystemIds, NA, NB])],
      routeSlots: { [SAVED_COURSE_SLOT_ID]: [NA, NB] },
    });
    const resolved = resolve(state, NOW_MS - EIGHT_HOURS_MS);
    expect(resolved.state.currentLocationId).toBe(NB);
    expect(resolved.state.activeRoute).toEqual([]);
  });
});

// ── IN_TRANSIT: single-leg completion only ────────────────────────────────────

describe('IN_TRANSIT offline resolution', () => {
  const baseState = freshState({
    gamePhase: 'IN_TRANSIT',
    activeHop: hop('sol', 'sys-2', 60),
    activeRoute: ['sys-3'],
    currentLocationId: 'sol',
  });

  it('completes at most the single active hop and queues remaining legs', () => {
    const result = resolve(baseState, NOW_MS - EIGHT_HOURS_MS); // 28,800s >> 60s hop
    expect(result.showWelcomeBack).toBe(true);
    expect(result.state.gamePhase).toBe('STAR_SYSTEM_HUB'); // no spaceport on sys-2
    expect(result.state.currentLocationId).toBe('sys-2');
    expect(result.state.activeHop).toBeNull();
    expect(result.state.ambushTriggeredThisLeg).toBe(false);
    // Leg 2 remains queued — no auto-jump.
    expect(result.state.activeRoute).toEqual(['sys-3']);
    expect(result.summary.arrivedAt).toBe('sys-2');
  });

  it('lands at SPACEPORT_WELCOME when the destination has a spaceport', () => {
    const result = resolve(baseState, NOW_MS - EIGHT_HOURS_MS, true);
    expect(result.state.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(result.state.activeRoute).toEqual(['sys-3']);
  });

  it('does not arrive when the hop outlasts the offline time', () => {
    const result = resolve(baseState, NOW_MS - 30_000); // 30s offline < 60s hop
    expect(result.state.gamePhase).toBe('IN_TRANSIT');
    expect(result.state.currentLocationId).toBe('sol');
    expect(result.state.activeHop?.remainingSeconds).toBe(30);
    expect(result.summary.transitRemainingSeconds).toBe(30);
    expect(result.state.activeRoute).toEqual(['sys-3']);
  });

  it('applies passive solar regen for idle time after arrival, capped at maxEnergy', () => {
    const lowEnergy = freshState({
      ...baseState,
      currentEnergy: 1,
    });
    // 8h offline = 480 EN of regen, but only (28,800 - 60)s idle after arrival
    const result = resolve(lowEnergy, NOW_MS - EIGHT_HOURS_MS);
    const expectedIdle = EIGHT_HOURS_MS / 1000 - 60;
    const expectedRegen = Math.floor((expectedIdle / 60) * 1.0);
    expect(result.state.currentEnergy).toBe(Math.min(100, 1 + expectedRegen));
    // energyRecharged reports the applied (clamped) delta, not nominal regen.
    expect(result.summary.energyRecharged).toBe(result.state.currentEnergy - 1);
  });

  it('does not mutate the input state', () => {
    const before: unknown = JSON.parse(JSON.stringify(baseState));
    resolve(baseState, NOW_MS - EIGHT_HOURS_MS);
    expect(baseState).toEqual(before);
    expect(Object.isFrozen(baseState.cargo)).toBe(true);
  });
});

// ── LANDED_MINING: simultaneous mining + solar regen ──────────────────────────

describe('LANDED_MINING offline resolution', () => {
  const miningState = freshState({
    gamePhase: 'LANDED_MINING',
    currentLocationId: 'earth',
    miningElement: 'Fe', // common → 30s cycle
    cargo: { Fe: 10 },
    discoveredElementIds: [26],
    currentEnergy: 50,
  });

  it('mines whole integer units offline with no cap', () => {
    const result = resolve(miningState, NOW_MS - EIGHT_HOURS_MS);
    // 28,800s / 30s cycle = 960 units
    expect(result.state.cargo).toEqual({ Fe: 970 });
    expect(result.summary.mined).toEqual({
      symbol: 'Fe',
      name: 'Iron',
      atomicNumber: 26,
      units: 960,
      newlyDiscovered: false,
    });
  });

  it('flags a first-time element as newly discovered without opening the live reveal', () => {
    const first = freshState({
      gamePhase: 'LANDED_MINING',
      miningElement: 'Cu',
      discoveredElementIds: [],
      lastDiscovery: null,
    });
    const result = resolve(first, NOW_MS - EIGHT_HOURS_MS);
    expect(result.summary.mined?.newlyDiscovered).toBe(true);
    expect(result.state.discoveredElementIds).toContain(29);
    expect(result.state.lastDiscovery).toBeNull();
  });

  it('recharges solar energy offline (+1.0 EN/min) with no offline cap', () => {
    const result = resolve(miningState, NOW_MS - EIGHT_HOURS_MS);
    // 28,800s = 480 min → 480 EN, capped at 100
    expect(result.state.currentEnergy).toBe(100);
    expect(result.summary.energyRecharged).toBe(50);
  });

  it('mines nothing when elapsed is shorter than one cycle', () => {
    const result = resolve(miningState, NOW_MS - 10_000); // 10s < 30s cycle
    expect(result.state.cargo).toEqual({ Fe: 10 });
    expect(result.summary.mined).toBeUndefined();
  });

  it('triggers END_GAME when the 118th element is mined offline', () => {
    const almostComplete = freshState({
      gamePhase: 'LANDED_MINING',
      miningElement: 'Og', // atomic 118, not yet discovered
      discoveredElementIds: Array.from({ length: 117 }, (_, i) => i + 1),
      endlessMode: false,
      currentEnergy: 100,
    });
    const result = resolve(almostComplete, NOW_MS - EIGHT_HOURS_MS);
    expect(result.state.gamePhase).toBe('END_GAME');
    expect(result.summary.codexVictory).toBe(true);
    expect(result.state.discoveredElementIds).toHaveLength(118);
    expect(result.state.discoveredElementIds).toContain(118);
  });

  it('does not trigger END_GAME in endless mode', () => {
    const endless = freshState({
      gamePhase: 'LANDED_MINING',
      miningElement: 'Og',
      discoveredElementIds: Array.from({ length: 117 }, (_, i) => i + 1),
      endlessMode: true,
      currentEnergy: 100,
    });
    const result = resolve(endless, NOW_MS - EIGHT_HOURS_MS);
    expect(result.state.gamePhase).toBe('LANDED_MINING');
    expect(result.state.endlessMode).toBe(true);
  });

  it('does not mutate the input state', () => {
    const before: unknown = JSON.parse(JSON.stringify(miningState));
    resolve(miningState, NOW_MS - EIGHT_HOURS_MS);
    expect(miningState).toEqual(before);
  });
});

// ── Other phases: solar regen only ────────────────────────────────────────────

describe('idle phases offline resolution', () => {
  it('regenerates energy for STAR_SYSTEM_HUB, capped at maxEnergy', () => {
    const state = freshState({ gamePhase: 'STAR_SYSTEM_HUB', currentEnergy: 99 });
    const result = resolve(state, NOW_MS - 120_000); // 2 min → +2 EN
    expect(result.state.currentEnergy).toBe(100);
    expect(result.summary.energyRecharged).toBe(1);
  });

  it('regenerates nothing for sub-minute offline', () => {
    const state = freshState({ gamePhase: 'STAR_SYSTEM_HUB', currentEnergy: 30 });
    const result = resolve(state, NOW_MS - 40_000); // 40s → floor(40/60) = 0
    expect(result.state.currentEnergy).toBe(30);
    expect(result.summary.energyRecharged).toBe(0);
    expect(result.showWelcomeBack).toBe(false);
  });

  it('does not mutate the input state', () => {
    const state = freshState({ gamePhase: 'SPACEPORT_WELCOME', currentEnergy: 70 });
    const before: unknown = JSON.parse(JSON.stringify(state));
    resolve(state, NOW_MS - EIGHT_HOURS_MS);
    expect(state).toEqual(before);
  });
});

// ── Integration with gameReducer (frozen state survives reducer round-trip) ────

describe('gameReducer immutability with offline-resolved state', () => {
  it('accepts a resolved state without mutation', () => {
    // 30s offline leaves the hop active (30s remaining), so a time-skip applies.
    const resolved = resolve(
      freshState({
        gamePhase: 'IN_TRANSIT',
        activeHop: hop('sol', 'sys-2', 60),
        activeRoute: [],
      }),
      NOW_MS - 30_000
    );
    expect(resolved.state.activeHop?.remainingSeconds).toBe(30);
    const next = gameReducer(resolved.state, {
      type: 'TIME_SKIP_CLICK',
      payload: { comboTier: 0 },
    });
    expect(next.gamePhase).toBe('IN_TRANSIT');
    expect(next.activeHop?.remainingSeconds).toBe(29);
    // The resolved input was not mutated by the reducer.
    expect(resolved.state.activeHop?.remainingSeconds).toBe(30);
    expect(resolved.state.currentLocationId).toBe('sol');
  });
});
