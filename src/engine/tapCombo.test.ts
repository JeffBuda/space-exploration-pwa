import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { GAME_CONSTANTS, PIRATE_EVASION } from './constants';
import { createInitialGameState, gameReducer, type GameState } from './gameStateMachine';
import { clampComboTier, NO_COMBO, registerTap, skipSecondsForTier } from './tapCombo';

const { CLICKER_DECAY_MS, CLICKER_MAX_TIER } = GAME_CONSTANTS;

describe('clampComboTier', () => {
  it.each([
    [0, 0],
    [7, 7],
    [3.9, 3],
    [-4, 0],
    [CLICKER_MAX_TIER, CLICKER_MAX_TIER],
    [CLICKER_MAX_TIER + 50, CLICKER_MAX_TIER],
    [Number.POSITIVE_INFINITY, CLICKER_MAX_TIER],
    [Number.NaN, 0],
  ])('tier %s becomes %s', (tier, expected) => {
    expect(clampComboTier(tier)).toBe(expected);
  });
});

describe('skipSecondsForTier', () => {
  it.each([
    [0, 1],
    [2, 1],
    [3, 2],
    [10, 20],
  ])('tier %i skips %i seconds', (tier, seconds) => {
    expect(skipSecondsForTier(tier)).toBe(seconds);
  });

  it('stops growing at the cap', () => {
    expect(skipSecondsForTier(CLICKER_MAX_TIER)).toBeGreaterThan(400);
    expect(skipSecondsForTier(CLICKER_MAX_TIER + 30)).toBe(skipSecondsForTier(CLICKER_MAX_TIER));
  });
});

describe('registerTap', () => {
  it('starts a streak at tier 0', () => {
    expect(registerTap(NO_COMBO, 5000)).toEqual({ tier: 0, lastTapAtMs: 5000 });
  });

  it('adds a tier when the pause is exactly the decay window', () => {
    const first = registerTap(NO_COMBO, 1000);
    expect(registerTap(first, 1000 + CLICKER_DECAY_MS).tier).toBe(1);
  });

  it('restarts when the pause is longer than the decay window', () => {
    const streak = registerTap(registerTap(NO_COMBO, 0), 100);
    expect(registerTap(streak, 100 + CLICKER_DECAY_MS + 1).tier).toBe(0);
  });

  it('matches a reference model for any sequence of pauses', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 2000 }), { maxLength: 60 }), (pauses) => {
        let combo = registerTap(NO_COMBO, 0);
        let now = 0;
        let streak = 0;
        for (const pause of pauses) {
          now += pause;
          combo = registerTap(combo, now);
          streak = pause <= CLICKER_DECAY_MS ? Math.min(streak + 1, CLICKER_MAX_TIER) : 0;
          expect(combo.tier).toBe(streak);
        }
      })
    );
  });
});

const clearLane = (state: GameState) => {
  const lane = state.universeEdges.find((edge) => !edge.hasPirates);
  if (!lane) throw new Error('test setup: no clear lane');
  return lane;
};

function transitWith(remainingSeconds: number): GameState {
  const base = createInitialGameState('tap-combo');
  const lane = clearLane(base);
  return {
    ...base,
    gamePhase: 'IN_TRANSIT',
    currentLocationId: lane.sourceId,
    activeRoute: [lane.targetId],
    activeHop: {
      fromNodeId: lane.sourceId,
      toNodeId: lane.targetId,
      remainingSeconds,
      energyCost: 1,
    },
  };
}

const skipped = (comboTier: number): number => {
  const start = transitWith(100_000);
  const next = gameReducer(start, { type: 'TIME_SKIP_CLICK', payload: { comboTier } });
  return 100_000 - (next.activeHop?.remainingSeconds ?? 0);
};

describe('TIME_SKIP_CLICK clamps the tier it receives', () => {
  it('treats a tier above the cap as the cap', () => {
    expect(skipped(CLICKER_MAX_TIER + 50)).toBe(skipSecondsForTier(CLICKER_MAX_TIER));
  });

  it('treats a negative, fractional or NaN tier as a whole tier from 0', () => {
    expect(skipped(-3)).toBe(1);
    expect(skipped(Number.NaN)).toBe(1);
    expect(skipped(3.9)).toBe(skipSecondsForTier(3));
  });
});

describe('EVASIVE_MANEUVERS clamps the tier it receives', () => {
  const ambush: GameState = {
    ...createInitialGameState('tap-combo'),
    gamePhase: 'PIRATE_ENCOUNTER',
    evasionProgress: 10,
  };
  const gained = (comboTier: number): number =>
    gameReducer(ambush, { type: 'EVASIVE_MANEUVERS', payload: { comboTier } }).evasionProgress - 10;

  it('caps the bonus at the pirate tier cap', () => {
    expect(gained(99)).toBe(gained(PIRATE_EVASION.MAX_COMBO_TIER));
  });

  it('gives the base gain for NaN or negative tiers', () => {
    expect(gained(Number.NaN)).toBe(PIRATE_EVASION.TAP_GAIN);
    expect(gained(-5)).toBe(PIRATE_EVASION.TAP_GAIN);
  });
});
