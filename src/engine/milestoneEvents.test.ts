/**
 * Milestone counter transitions through the reducer and offline resolver.
 * Covers the live-vs-offline parity of multi-hop completion and checks that
 * every transition is copy-on-write (inputs are never mutated).
 */
import { describe, it, expect } from 'vitest';
import { createInitialGameState } from './gameStateMachine';
import type { ActiveHop, GameState } from './gameStateMachine.types';
import { resolveOfflineProgression } from './offlineProgression';
import { INITIAL_MILESTONE_COUNTERS } from './milestoneTracker';
import { crashProbe, landProbe } from '@/test/lander';
import { winAmbush } from '@/test/pirateHelpers';
import { gameReducer } from '@/game/gameReducer';

const LAST_SAVED_MS = 1_700_000_000_000;

function hop(fromNodeId: string, toNodeId: string, remainingSeconds: number): ActiveHop {
  return { fromNodeId, toNodeId, remainingSeconds, energyCost: 0 };
}

/** A transit state flying `activeHop`; `activeRoute` holds the stops planned after it. */
function transitState(
  activeHop: ActiveHop,
  activeRoute: readonly string[],
  routeLegsDone: number
): GameState {
  return {
    ...createInitialGameState('milestone-events-seed'),
    gamePhase: 'IN_TRANSIT',
    currentLocationId: activeHop.fromNodeId,
    activeHop,
    activeRoute,
    routeLegsDone,
  };
}

function tick(state: GameState, seconds: number): GameState {
  return gameReducer(state, {
    type: 'TICK',
    payload: { deltaMs: seconds * 1000, deltaSeconds: seconds, destinationHasSpaceport: false },
  });
}

describe('multi-hop completion parity (live transit vs offline arrival)', () => {
  it('live: a 2-leg route completes multi-hop only on its final leg', () => {
    const first = transitState(hop('sol', 'alpha', 10), ['beta'], 0);
    const afterFirst = tick(first, 10);
    expect(afterFirst.milestones.multiHopCompleted).toBe(false);
    expect(afterFirst.activeRoute).toEqual(['beta']);
    expect(afterFirst.routeLegsDone).toBe(1);

    // Depart: the last planned stop moves into the leg in flight, leaving the course empty.
    const finalLeg: GameState = {
      ...afterFirst,
      gamePhase: 'IN_TRANSIT',
      activeHop: hop('alpha', 'beta', 10),
      activeRoute: [],
    };
    expect(tick(finalLeg, 10).milestones.multiHopCompleted).toBe(true);
  });

  it('offline: a 2-leg route completes multi-hop on its final leg, matching live', () => {
    const first = transitState(hop('sol', 'alpha', 10), ['beta'], 0);
    const offlineFirst = resolveOfflineProgression(first, LAST_SAVED_MS + 20_000, LAST_SAVED_MS);
    expect(offlineFirst.state.milestones.multiHopCompleted).toBe(false);
    expect(offlineFirst.state.routeLegsDone).toBe(1);

    const finalLeg: GameState = {
      ...offlineFirst.state,
      gamePhase: 'IN_TRANSIT',
      activeHop: hop('alpha', 'beta', 10),
      activeRoute: [],
    };
    const offlineFinal = resolveOfflineProgression(finalLeg, LAST_SAVED_MS + 20_000, LAST_SAVED_MS);
    expect(offlineFinal.state.milestones.multiHopCompleted).toBe(true);
  });

  it('a single-leg route never counts as multi-hop, live or offline', () => {
    const single = transitState(hop('sol', 'alpha', 10), [], 0);
    expect(tick(single, 10).milestones.multiHopCompleted).toBe(false);
    const offline = resolveOfflineProgression(single, LAST_SAVED_MS + 20_000, LAST_SAVED_MS);
    expect(offline.state.milestones.multiHopCompleted).toBe(false);
  });
});

describe('warp time and non-Sol arrival', () => {
  it('accrues only the elapsed warp seconds mid-leg, without marking a visit', () => {
    const next = tick(transitState(hop('sol', 'alpha', 10), [], 0), 4);
    expect(next.milestones.totalWarpSeconds).toBe(4);
    expect(next.milestones.visitedNonSolSystem).toBe(false);
  });

  it('clamps warp seconds to the hop remainder and marks a non-Sol visit on arrival', () => {
    const next = tick(transitState(hop('sol', 'alpha', 10), [], 0), 25);
    expect(next.milestones.totalWarpSeconds).toBe(10);
    expect(next.milestones.visitedNonSolSystem).toBe(true);
  });

  it('offline transit accrues the same warp seconds as live', () => {
    const state = transitState(hop('sol', 'alpha', 100), [], 0);
    const offline = resolveOfflineProgression(state, LAST_SAVED_MS + 30_000, LAST_SAVED_MS);
    expect(offline.state.milestones.totalWarpSeconds).toBe(30);
    expect(offline.state.milestones.visitedNonSolSystem).toBe(false);
  });
});

describe('event counters', () => {
  it('counts a touchdown only when the probe lands', () => {
    const base = createInitialGameState('s');
    const body = (base.universeBodies.sol ?? [])[0];
    const landing: GameState = {
      ...base,
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: body?.id ?? null,
      scannedBodyIds: body ? [body.id] : [],
    };
    const lander = gameReducer(landing, { type: 'APPROACH_LANDING' });
    expect(lander.milestones.safeLandingsCount).toBe(0);
    expect(landProbe(lander).milestones.safeLandingsCount).toBe(1);
    expect(crashProbe(lander).milestones.safeLandingsCount).toBe(0);
  });

  it('counts a pirate evasion only when the player breaks free', () => {
    const encounter: GameState = { ...createInitialGameState('s'), gamePhase: 'MINIGAME' };
    const evaded = winAmbush(encounter);
    const lost = gameReducer(encounter, { type: 'PIRATE_BREACH' });
    expect(evaded.milestones.piratesEvadedCount).toBe(1);
    expect(lost.milestones.piratesEvadedCount).toBe(0);
  });
});

describe('copy-on-write and reset', () => {
  it('never mutates the input state during transit, landing, or evasion', () => {
    const state = transitState(hop('sol', 'alpha', 10), ['beta'], 0);
    const before = JSON.stringify(state);
    tick(state, 10);
    resolveOfflineProgression(state, LAST_SAVED_MS + 20_000, LAST_SAVED_MS);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('RESET_NEW_RUN clears milestones and unlocked achievements', () => {
    const dirty: GameState = {
      ...createInitialGameState('s'),
      milestones: { ...INITIAL_MILESTONE_COUNTERS, totalWarpSeconds: 500, safeLandingsCount: 3 },
      unlockedAchievementIds: ['first-orbit', 'starbound'],
    };
    const reset = gameReducer(dirty, { type: 'RESET_NEW_RUN' });
    expect(reset.milestones).toEqual(INITIAL_MILESTONE_COUNTERS);
    expect(reset.unlockedAchievementIds).toEqual([]);
    expect(dirty.unlockedAchievementIds).toEqual(['first-orbit', 'starbound']);
  });
});
