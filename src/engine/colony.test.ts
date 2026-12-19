import { describe, expect, it } from 'vitest';
import { deepFreeze } from '@/test/deepFreeze';
import { createInitialGameState } from './gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { COLONY_CONSTANTS } from './constants';
import {
  advanceColonyBuild,
  colonyPayoutCreditsPerHour,
  cumulativeTimeSeconds,
  earnedProfitSharePct,
  establishBlocker,
  handleEstablishColony,
  handleFinishColony,
  progressToNextTier,
  staticBaselineElementPrice,
  tierTimeSeconds,
} from './colony';
import type { GameState } from './gameStateMachine.types';

/** Orbiting a scanned Safe body of Sol that has minables, with enough credits to establish. */
function readyToEstablish(seed: string): { state: GameState; bodyId: string } {
  const initial = createInitialGameState(seed);
  const bodies = initial.universeBodies.sol;
  const body = bodies.find((b) => b.safety === 'Safe' && b.minableElements.length > 0);
  if (!body) throw new Error('fixture lacks a safe minable body');
  const bodyId = body.id;
  const state: GameState = deepFreeze({
    ...initial,
    gamePhase: 'ORBITING_BODY',
    selectedBodyId: bodyId,
    scannedBodyIds: [bodyId],
    credits: COLONY_CONSTANTS.BASE_ESTABLISH_COST_CR,
  });
  return { state, bodyId };
}

describe('establishment time math', () => {
  it('costs exponentially longer per tier: 600s, 1200s, 2400s…', () => {
    expect(tierTimeSeconds(1)).toBe(COLONY_CONSTANTS.BASE_BUILD_SECONDS);
    expect(tierTimeSeconds(2)).toBe(COLONY_CONSTANTS.BASE_BUILD_SECONDS * 2);
    expect(tierTimeSeconds(3)).toBe(COLONY_CONSTANTS.BASE_BUILD_SECONDS * 4);
    expect(tierTimeSeconds(25)).toBe(
      COLONY_CONSTANTS.BASE_BUILD_SECONDS * 2 ** (COLONY_CONSTANTS.MAX_SHARE_PCT - 1)
    );
  });

  it('cumulative time to each tier', () => {
    expect(cumulativeTimeSeconds(0)).toBe(0);
    expect(cumulativeTimeSeconds(1)).toBe(600);
    expect(cumulativeTimeSeconds(2)).toBe(1800);
    expect(cumulativeTimeSeconds(3)).toBe(4200);
  });

  it('earned tier follows whole completed tiers only', () => {
    expect(earnedProfitSharePct(0)).toBe(0);
    expect(earnedProfitSharePct(599)).toBe(0);
    expect(earnedProfitSharePct(600)).toBe(1);
    expect(earnedProfitSharePct(1799)).toBe(1);
    expect(earnedProfitSharePct(1800)).toBe(2);
    expect(earnedProfitSharePct(cumulativeTimeSeconds(25))).toBe(25);
    expect(earnedProfitSharePct(Number.MAX_SAFE_INTEGER)).toBe(25);
  });

  it('progress to the next tier caps at the final tier', () => {
    expect(
      progressToNextTier({ bodyId: 'b', progressSeconds: 300, establishedAtElapsedSeconds: 0 })
    ).toEqual({
      tier: 0,
      progressPct: 50,
      secondsToNext: 300,
    });
    expect(
      progressToNextTier({
        bodyId: 'b',
        progressSeconds: cumulativeTimeSeconds(25),
        establishedAtElapsedSeconds: 0,
      })
    ).toEqual({ tier: 25, progressPct: 100, secondsToNext: 0 });
  });
});

describe('eligibility', () => {
  it('accepts a scanned Safe body with minables, no colony and no establishment in progress', () => {
    const { state, bodyId } = readyToEstablish('colony-eligibility-seed');
    expect(establishBlocker(state, bodyId)).toBeNull();
  });

  it('refuses an unscanned body', () => {
    const { state, bodyId } = readyToEstablish('colony-eligibility-seed');
    expect(establishBlocker({ ...state, scannedBodyIds: [] }, bodyId)).toContain('Scan');
  });

  it('refuses an unsafe body', () => {
    const initial = createInitialGameState('colony-eligibility-seed');
    const unsafe = Object.values(initial.universeBodies)
      .flat()
      .find((b) => b.safety === 'Unsafe');
    if (!unsafe) throw new Error('fixture lacks an unsafe body');
    const state: GameState = deepFreeze({
      ...initial,
      gamePhase: 'ORBITING_BODY',
      currentLocationId: unsafe.systemId,
      selectedBodyId: unsafe.id,
      scannedBodyIds: [unsafe.id],
      credits: COLONY_CONSTANTS.BASE_ESTABLISH_COST_CR,
    });
    expect(establishBlocker(state, unsafe.id)).toContain('unsafe');
  });

  it('refuses a body that already has a colony', () => {
    const { state, bodyId } = readyToEstablish('colony-eligibility-seed');
    const withColony: GameState = {
      ...state,
      colonies: [{ bodyId, profitSharePct: 5, establishedAtElapsedSeconds: 100 }],
    };
    expect(establishBlocker(withColony, bodyId)).toContain('already');
  });

  it('refuses when another establishment is in progress', () => {
    const { state, bodyId } = readyToEstablish('colony-eligibility-seed');
    const busy: GameState = {
      ...state,
      colonyEstablishment: {
        bodyId: 'some-other-body',
        progressSeconds: 0,
        establishedAtElapsedSeconds: 0,
      },
    };
    expect(establishBlocker(busy, bodyId)).toContain('already in progress');
  });

  it('refuses when the establishment cost is not affordable', () => {
    const { state, bodyId } = readyToEstablish('colony-eligibility-seed');
    const broke: GameState = { ...state, credits: COLONY_CONSTANTS.BASE_ESTABLISH_COST_CR - 1 };
    expect(establishBlocker(broke, bodyId)).toContain(
      String(COLONY_CONSTANTS.BASE_ESTABLISH_COST_CR)
    );
  });
});

describe('establish, advance and finish', () => {
  it('ESTABLISH_COLONY deducts the cost upfront, ledgers it and starts counting up', () => {
    const { state, bodyId } = readyToEstablish('colony-establish-seed');
    const frozen = deepFreeze(state);
    const next = handleEstablishColony(frozen, {
      type: 'ESTABLISH_COLONY',
      payload: { bodyId },
    });
    expect(next).not.toBe(state);
    expect(next.credits).toBe(0);
    expect(next.colonyEstablishment).toEqual({
      bodyId,
      progressSeconds: 0,
      establishedAtElapsedSeconds: state.elapsedSeconds,
    });
    const entry = next.financialLedger.at(-1);
    expect(entry?.kind).toBe('COLONY_ESTABLISH');
    expect(entry?.deltaCredits).toBe(-COLONY_CONSTANTS.BASE_ESTABLISH_COST_CR);
    // The input is never mutated.
    expect(state.colonyEstablishment).toBeNull();
    expect(state.credits).toBe(COLONY_CONSTANTS.BASE_ESTABLISH_COST_CR);
  });

  it('ESTABLISH_COLONY is refused when ineligible', () => {
    const { state, bodyId } = readyToEstablish('colony-establish-seed');
    const notOrbiting: GameState = { ...state, gamePhase: 'STAR_SYSTEM_HUB' };
    expect(
      handleEstablishColony(notOrbiting, { type: 'ESTABLISH_COLONY', payload: { bodyId } })
    ).toBe(notOrbiting);
    const unscanned = { ...state, scannedBodyIds: [] };
    expect(
      handleEstablishColony(unscanned, { type: 'ESTABLISH_COLONY', payload: { bodyId } })
    ).toBe(unscanned);
  });

  it('advanceColonyBuild counts up and caps at the final tier', () => {
    const { state, bodyId } = readyToEstablish('colony-establish-seed');
    const established = handleEstablishColony(state, {
      type: 'ESTABLISH_COLONY',
      payload: { bodyId },
    });
    const advanced = advanceColonyBuild(established, 700);
    expect(advanced.colonyEstablishment?.progressSeconds).toBe(700);
    expect(earnedProfitSharePct(advanced.colonyEstablishment?.progressSeconds ?? 0)).toBe(1);
    const capped = advanceColonyBuild(advanced, Number.MAX_SAFE_INTEGER);
    expect(capped.colonyEstablishment?.progressSeconds).toBe(cumulativeTimeSeconds(25));
    expect(advanceColonyBuild(state, 100)).toBe(state); // no establishment
    expect(advanceColonyBuild(established, 0)).toBe(established);
  });

  it('FINISH_COLONY refuses below 1% and out of orbit', () => {
    const { state, bodyId } = readyToEstablish('colony-finish-seed');
    const established = handleEstablishColony(state, {
      type: 'ESTABLISH_COLONY',
      payload: { bodyId },
    });
    expect(handleFinishColony(established, { type: 'FINISH_COLONY', payload: { bodyId } })).toBe(
      established
    );
    const notOrbiting: GameState = { ...established, gamePhase: 'STAR_SYSTEM_HUB' };
    expect(handleFinishColony(notOrbiting, { type: 'FINISH_COLONY', payload: { bodyId } })).toBe(
      notOrbiting
    );
  });

  it('FINISH_COLONY locks in the earned tier, activates the colony and ledgers it', () => {
    const { state, bodyId } = readyToEstablish('colony-finish-seed');
    const established = handleEstablishColony(state, {
      type: 'ESTABLISH_COLONY',
      payload: { bodyId },
    });
    const advanced = advanceColonyBuild(established, COLONY_CONSTANTS.BASE_BUILD_SECONDS);
    expect(earnedProfitSharePct(advanced.colonyEstablishment?.progressSeconds ?? 0)).toBe(1);
    const finished = handleFinishColony(advanced, { type: 'FINISH_COLONY', payload: { bodyId } });
    expect(finished.colonyEstablishment).toBeNull();
    expect(finished.colonies).toEqual([
      { bodyId, profitSharePct: 1, establishedAtElapsedSeconds: advanced.elapsedSeconds },
    ]);
    const entry = finished.financialLedger.at(-1);
    expect(entry?.kind).toBe('COLONY_ESTABLISH');
    expect(entry?.deltaCredits).toBe(0);
    expect(entry?.description).toContain('1% profit share');
  });

  it('payouts scale with the profit share and stay whole credits', () => {
    const { state, bodyId } = readyToEstablish('colony-payout-seed');
    const established = handleEstablishColony(state, {
      type: 'ESTABLISH_COLONY',
      payload: { bodyId },
    });
    const advanced = advanceColonyBuild(established, cumulativeTimeSeconds(10));
    const finished = handleFinishColony(advanced, { type: 'FINISH_COLONY', payload: { bodyId } });
    const colony = finished.colonies[0];
    const price = staticBaselineElementPrice(finished);
    expect(colony.profitSharePct).toBe(10);
    expect(colonyPayoutCreditsPerHour(colony, finished)).toBe(
      Math.floor(COLONY_CONSTANTS.PAYOUT_ELEMENTS_PER_HOUR * price * 0.1)
    );
  });

  it('plays through the reducer end to end', () => {
    const { state, bodyId } = readyToEstablish('colony-reducer-seed');
    const established = gameReducer(state, { type: 'ESTABLISH_COLONY', payload: { bodyId } });
    const ticking = gameReducer(established, {
      type: 'TICK',
      payload: { deltaMs: 600_000, deltaSeconds: COLONY_CONSTANTS.BASE_BUILD_SECONDS },
    });
    const finished = gameReducer(ticking, { type: 'FINISH_COLONY', payload: { bodyId } });
    expect(finished.colonies).toHaveLength(1);
    expect(finished.colonies[0].profitSharePct).toBe(1);
  });
});

describe('takeoff forfeits partial progress', () => {
  it('keeps completed tiers and drops progress toward the next one', () => {
    const { state, bodyId } = readyToEstablish('colony-takeoff-seed');
    const established = handleEstablishColony(state, {
      type: 'ESTABLISH_COLONY',
      payload: { bodyId },
    });
    // 2500s: tier 2 earned (1800s), 700s toward tier 3.
    const advanced = advanceColonyBuild(established, 2500);
    expect(earnedProfitSharePct(advanced.colonyEstablishment?.progressSeconds ?? 0)).toBe(2);
    const landed: GameState = {
      ...advanced,
      gamePhase: 'LANDED_MINING',
      miningElement: 'Fe',
    };
    const after = gameReducer(landed, { type: 'TAKE_OFF' });
    expect(after.gamePhase).toBe('ORBITING_BODY');
    expect(after.colonyEstablishment?.progressSeconds).toBe(cumulativeTimeSeconds(2));
    expect(after.colonyEstablishment?.bodyId).toBe(bodyId);
  });

  it('cancels cleanly below 1%', () => {
    const { state, bodyId } = readyToEstablish('colony-takeoff-seed');
    const established = handleEstablishColony(state, {
      type: 'ESTABLISH_COLONY',
      payload: { bodyId },
    });
    const advanced = advanceColonyBuild(established, 300);
    const landed: GameState = {
      ...advanced,
      gamePhase: 'LANDED_MINING',
      miningElement: 'Fe',
    };
    const after = gameReducer(landed, { type: 'TAKE_OFF' });
    expect(after.colonyEstablishment).toBeNull();
  });
});
