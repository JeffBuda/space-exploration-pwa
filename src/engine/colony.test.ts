import { describe, expect, it } from 'vitest';
import { deepFreeze } from '@/test/deepFreeze';
import { createInitialGameState } from './gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import {
  COLONY_CONSTANTS,
  FALLBACK_STATIC_AVERAGE_CREDITS,
  HOURLY_MAINTENANCE_COST_CR,
} from './constants';
import {
  advanceColonyBuild,
  colonyCriteria,
  colonyPayoutAtTier,
  colonyPayoutCreditsPerHour,
  colonyStatusView,
  cumulativeTimeSeconds,
  earnedProfitSharePct,
  establishBlocker,
  handleEstablishColony,
  handleFinishColony,
  handleRemoveColony,
  progressToNextTier,
  settleColonyBuilds,
  staticBaselineElementPrice,
  tierTimeSeconds,
} from './colony';
import type { CelestialBody, GameState } from './gameStateMachine.types';

/** Orbiting a scanned body of Sol that has minables, with enough credits to establish. */
function bodyNameIn(state: GameState, bodyId: string): string {
  return state.universeBodies.sol.find((b) => b.id === bodyId)?.name ?? bodyId;
}

function readyToEstablish(seed: string): { state: GameState; bodyId: string } {
  const initial = createInitialGameState(seed);
  const bodies = initial.universeBodies.sol;
  const body = bodies.find((b) => b.minableElements.length > 0);
  if (!body) throw new Error('fixture lacks a safe minable body');
  const bodyId = body.id;
  const state: GameState = deepFreeze({
    ...initial,
    gamePhase: 'ORBITING_BODY',
    selectedBodyId: bodyId,
    scannedBodyIds: [bodyId],
    credits: COLONY_CONSTANTS.ESTABLISH_COST_CR,
  });
  return { state, bodyId };
}

describe('establishment time math', () => {
  it('costs exponentially longer per tier: 600s, 1200s, 2400s…', () => {
    expect(tierTimeSeconds(1)).toBe(COLONY_CONSTANTS.FIRST_TIER_BUILD_SECONDS);
    expect(tierTimeSeconds(2)).toBe(COLONY_CONSTANTS.FIRST_TIER_BUILD_SECONDS * 2);
    expect(tierTimeSeconds(3)).toBe(COLONY_CONSTANTS.FIRST_TIER_BUILD_SECONDS * 4);
    expect(tierTimeSeconds(25)).toBe(
      COLONY_CONSTANTS.FIRST_TIER_BUILD_SECONDS * 2 ** (COLONY_CONSTANTS.MAX_PROFIT_SHARE_PCT - 1)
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
  it('accepts an orbited body with no colony, no build in progress and enough credits', () => {
    const { state, bodyId } = readyToEstablish('colony-eligibility-seed');
    expect(establishBlocker(state, bodyId)).toBeNull();
  });

  it('accepts an unscanned body', () => {
    const { state, bodyId } = readyToEstablish('colony-eligibility-seed');
    expect(establishBlocker({ ...state, scannedBodyIds: [] }, bodyId)).toBeNull();
  });

  it('accepts a barren body with nothing to mine', () => {
    const { state, bodyId } = readyToEstablish('colony-eligibility-seed');
    const barren = state.universeBodies.sol.map((b) =>
      b.id === bodyId ? { ...b, minableElements: [] } : b
    );
    const withBarren = { ...state, universeBodies: { ...state.universeBodies, sol: barren } };
    expect(establishBlocker(withBarren, bodyId)).toBeNull();
  });

  it('refuses a body that already has a colony', () => {
    const { state, bodyId } = readyToEstablish('colony-eligibility-seed');
    const withColony: GameState = {
      ...state,
      colonies: [{ bodyId, profitSharePct: 5, establishedAtElapsedSeconds: 100, totalProfitCr: 0 }],
    };
    expect(establishBlocker(withColony, bodyId)).toContain('already');
  });

  it('refuses a body whose own build is already under way', () => {
    const { state, bodyId } = readyToEstablish('colony-eligibility-seed');
    const building = handleEstablishColony(state, bodyId);
    const topped: GameState = { ...building, credits: COLONY_CONSTANTS.ESTABLISH_COST_CR };
    expect(establishBlocker(topped, bodyId)).toBe(
      `A mining colony is already being built on ${bodyNameIn(state, bodyId)}.`
    );
    expect(handleEstablishColony(topped, bodyId)).toBe(topped);
  });

  it('is not blocked by builds under way on other bodies', () => {
    const { state, bodyId } = readyToEstablish('colony-eligibility-seed');
    const busy: GameState = {
      ...state,
      colonyEstablishments: [
        { bodyId: 'some-other-body', progressSeconds: 0, establishedAtElapsedSeconds: 0 },
        { bodyId: 'yet-another-body', progressSeconds: 0, establishedAtElapsedSeconds: 0 },
      ],
    };
    expect(establishBlocker(busy, bodyId)).toBeNull();
  });

  it('refuses when the establishment cost is not affordable', () => {
    const { state, bodyId } = readyToEstablish('colony-eligibility-seed');
    const broke: GameState = { ...state, credits: COLONY_CONSTANTS.ESTABLISH_COST_CR - 1 };
    expect(establishBlocker(broke, bodyId)).toContain(String(COLONY_CONSTANTS.ESTABLISH_COST_CR));
  });
});

describe('establish, advance and finish', () => {
  it('ESTABLISH_COLONY deducts the cost upfront, ledgers it and starts counting up', () => {
    const { state, bodyId } = readyToEstablish('colony-establish-seed');
    const frozen = deepFreeze(state);
    const next = handleEstablishColony(frozen, bodyId);
    expect(next).not.toBe(state);
    expect(next.credits).toBe(0);
    expect(next.colonyEstablishments).toEqual([
      { bodyId, progressSeconds: 0, establishedAtElapsedSeconds: state.elapsedSeconds },
    ]);
    const entry = next.financialLedger.at(-1);
    expect(entry?.kind).toBe('COLONY_ESTABLISH');
    expect(entry?.deltaCredits).toBe(-COLONY_CONSTANTS.ESTABLISH_COST_CR);
    // The input is never mutated.
    expect(state.colonyEstablishments).toEqual([]);
    expect(state.credits).toBe(COLONY_CONSTANTS.ESTABLISH_COST_CR);
  });

  it('ESTABLISH_COLONY is refused when ineligible', () => {
    const { state, bodyId } = readyToEstablish('colony-establish-seed');
    const notOrbiting: GameState = { ...state, gamePhase: 'STAR_SYSTEM_HUB' };
    expect(handleEstablishColony(notOrbiting, bodyId)).toBe(notOrbiting);
    const broke = { ...state, credits: COLONY_CONSTANTS.ESTABLISH_COST_CR - 1 };
    expect(handleEstablishColony(broke, bodyId)).toBe(broke);
  });

  it('advanceColonyBuild counts up and caps at the final tier', () => {
    const { state, bodyId } = readyToEstablish('colony-establish-seed');
    const established = handleEstablishColony(state, bodyId);
    const advanced = advanceColonyBuild(established, 700);
    expect(advanced.colonyEstablishments[0].progressSeconds).toBe(700);
    expect(earnedProfitSharePct(advanced.colonyEstablishments[0].progressSeconds)).toBe(1);
    const capped = advanceColonyBuild(advanced, Number.MAX_SAFE_INTEGER);
    expect(capped.colonyEstablishments[0].progressSeconds).toBe(cumulativeTimeSeconds(25));
    expect(advanceColonyBuild(state, 100)).toBe(state); // no establishment
    expect(advanceColonyBuild(established, 0)).toBe(established);
  });

  it('FINISH_COLONY refuses below 1% and out of orbit', () => {
    const { state, bodyId } = readyToEstablish('colony-finish-seed');
    const established = handleEstablishColony(state, bodyId);
    expect(handleFinishColony(established, bodyId)).toBe(established);
    const notOrbiting: GameState = { ...established, gamePhase: 'STAR_SYSTEM_HUB' };
    expect(handleFinishColony(notOrbiting, bodyId)).toBe(notOrbiting);
  });

  it('FINISH_COLONY locks in the earned tier, activates the colony and ledgers it', () => {
    const { state, bodyId } = readyToEstablish('colony-finish-seed');
    const established = handleEstablishColony(state, bodyId);
    const advanced = advanceColonyBuild(established, COLONY_CONSTANTS.FIRST_TIER_BUILD_SECONDS);
    expect(earnedProfitSharePct(advanced.colonyEstablishments[0].progressSeconds)).toBe(1);
    const finished = handleFinishColony(advanced, bodyId);
    expect(finished.colonyEstablishments).toEqual([]);
    expect(finished.colonies).toEqual([
      {
        bodyId,
        profitSharePct: 1,
        establishedAtElapsedSeconds: advanced.elapsedSeconds,
        totalProfitCr: 0,
      },
    ]);
    const entry = finished.financialLedger.at(-1);
    expect(entry?.kind).toBe('COLONY_ESTABLISH');
    expect(entry?.deltaCredits).toBe(0);
    expect(entry?.description).toContain('1% profit share');
  });

  it('payouts scale with the profit share and stay whole credits', () => {
    const { state, bodyId } = readyToEstablish('colony-payout-seed');
    const established = handleEstablishColony(state, bodyId);
    const advanced = advanceColonyBuild(established, cumulativeTimeSeconds(10));
    const finished = handleFinishColony(advanced, bodyId);
    const colony = finished.colonies[0];
    const price = staticBaselineElementPrice(finished);
    expect(colony.profitSharePct).toBe(10);
    expect(colonyPayoutCreditsPerHour(colony, finished)).toBe(
      Math.floor(COLONY_CONSTANTS.PAYOUT_ELEMENT_UNITS_PER_HOUR * price * 0.1)
    );
  });

  it('plays through the reducer end to end', () => {
    const { state, bodyId } = readyToEstablish('colony-reducer-seed');
    const established = gameReducer(state, { type: 'ESTABLISH_COLONY', payload: { bodyId } });
    const ticking = gameReducer(established, {
      type: 'TICK',
      payload: { deltaMs: 600_000, deltaSeconds: COLONY_CONSTANTS.FIRST_TIER_BUILD_SECONDS },
    });
    const finished = gameReducer(ticking, { type: 'FINISH_COLONY', payload: { bodyId } });
    expect(finished.colonies).toHaveLength(1);
    expect(finished.colonies[0].profitSharePct).toBe(1);
  });
});

describe('leaving the establishing state', () => {
  /** A build under way on a body of Sol, with the ship still orbiting it after `seconds`. */
  function building(seed: string, seconds: number): { state: GameState; bodyId: string } {
    const { state, bodyId } = readyToEstablish(seed);
    const advanced = advanceColonyBuild(handleEstablishColony(state, bodyId), seconds);
    return { state: deepFreeze(advanced), bodyId };
  }

  it.each([
    [COLONY_CONSTANTS.FIRST_TIER_BUILD_SECONDS, 1],
    [cumulativeTimeSeconds(2) - 1, 1],
    [cumulativeTimeSeconds(2), 2],
    [cumulativeTimeSeconds(2) + tierTimeSeconds(3) / 2, 2],
    [cumulativeTimeSeconds(3) - 1, 2],
    [cumulativeTimeSeconds(3), 3],
  ])('leaving after %fs of building locks in %i%, never a partial percent', (seconds, tier) => {
    const { state, bodyId } = building('colony-leave-seed', seconds);
    const left = gameReducer(state, { type: 'BACK_TO_SYSTEM' });
    expect(left.colonyEstablishments).toEqual([]);
    expect(left.colonies).toEqual([
      {
        bodyId,
        profitSharePct: tier,
        establishedAtElapsedSeconds: state.elapsedSeconds,
        totalProfitCr: 0,
      },
    ]);
    const note = left.financialLedger[left.financialLedger.length - 1];
    expect(note.kind).toBe('COLONY_ESTABLISH');
    expect(note.description).toContain(`${String(tier)}% profit share`);
  });

  it('loses the build, without a refund, when it leaves before the first tier', () => {
    const { state } = building(
      'colony-leave-early-seed',
      COLONY_CONSTANTS.FIRST_TIER_BUILD_SECONDS - 1
    );
    const left = gameReducer(state, { type: 'BACK_TO_SYSTEM' });
    expect(left.colonyEstablishments).toEqual([]);
    expect(left.colonies).toEqual([]);
    expect(left.credits).toBe(state.credits);
    const note = left.financialLedger[left.financialLedger.length - 1];
    expect(note.kind).toBe('COLONY_REMOVE');
    expect(note.description).toContain('before the colony earned 1%');
  });

  it('keeps building while the ship stays in orbit', () => {
    const { state } = building('colony-stay-seed', 100);
    expect(settleColonyBuilds(state)).toBe(state);
    const ticked = gameReducer(state, {
      type: 'TICK',
      payload: { deltaMs: 600_000, deltaSeconds: 600 },
    });
    expect(ticked.colonies).toEqual([]);
    expect(ticked.colonyEstablishments.map((build) => build.progressSeconds)).toEqual([700]);
  });

  it('only advances a build while its body is orbited', () => {
    const { state } = building('colony-idle-seed', 100);
    const hub: GameState = { ...state, gamePhase: 'STAR_SYSTEM_HUB' };
    expect(advanceColonyBuild(hub, 700)).toBe(hub);
  });

  it('ends the build when the ship starts a landing', () => {
    const { state, bodyId } = building('colony-land-seed', 700);
    const landing = gameReducer(state, { type: 'APPROACH_LANDING' });
    expect(landing.gamePhase).toBe('MINIGAME');
    expect(landing.colonyEstablishments).toEqual([]);
    expect(landing.colonies.map((colony) => [colony.bodyId, colony.profitSharePct])).toEqual([
      [bodyId, 1],
    ]);
  });

  it('ends the build when the ship moves on to orbit another body', () => {
    const { state, bodyId } = building('colony-switch-seed', 1900);
    const other = state.universeBodies.sol.find((b) => b.id !== bodyId);
    if (!other) throw new Error('fixture lacks a second body');
    const switched = gameReducer(
      { ...state, scannedBodyIds: [bodyId, other.id] },
      { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: other.id } }
    );
    expect(switched.selectedBodyId).toBe(other.id);
    expect(switched.colonyEstablishments).toEqual([]);
    expect(switched.colonies.map((colony) => [colony.bodyId, colony.profitSharePct])).toEqual([
      [bodyId, 2],
    ]);
  });

  it('finishes a build an older save left running outside orbit on the next action', () => {
    const { state, bodyId } = building('colony-stranded-seed', 700);
    const stranded: GameState = { ...state, gamePhase: 'STAR_SYSTEM_HUB', selectedBodyId: null };
    const next = gameReducer(stranded, {
      type: 'TICK',
      payload: { deltaMs: 1000, deltaSeconds: 1 },
    });
    expect(next.colonyEstablishments).toEqual([]);
    expect(next.colonies.map((colony) => [colony.bodyId, colony.profitSharePct])).toEqual([
      [bodyId, 1],
    ]);
  });

  it('lets the next body be settled once the first colony is locked in', () => {
    const { state, bodyId: first } = building('colony-next-seed', 700);
    const left = gameReducer(state, { type: 'BACK_TO_SYSTEM' });
    const other = left.universeBodies.sol.find((b) => b.id !== first);
    if (!other) throw new Error('fixture lacks a second body');
    const orbitingOther: GameState = {
      ...left,
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: other.id,
      credits: COLONY_CONSTANTS.ESTABLISH_COST_CR,
    };
    const next = gameReducer(orbitingOther, {
      type: 'ESTABLISH_COLONY',
      payload: { bodyId: other.id },
    });
    expect(next.colonies.map((colony) => colony.bodyId)).toEqual([first]);
    expect(next.colonyEstablishments.map((build) => build.bodyId)).toEqual([other.id]);
  });
});

describe('colony criteria', () => {
  it('a moon is eligible exactly like a planet', () => {
    const { state, bodyId } = readyToEstablish('colony-moon-seed');
    const planet = state.universeBodies.sol.find((b) => b.id === bodyId);
    if (!planet) throw new Error('fixture lacks the planet');
    const moon: CelestialBody = {
      ...planet,
      id: `${planet.id}:m9`,
      kind: 'moon',
      parentBodyId: planet.id,
      name: 'Test moon',
    };
    const withMoon: GameState = deepFreeze({
      ...state,
      universeBodies: {
        ...state.universeBodies,
        sol: [...state.universeBodies.sol, moon],
      },
      selectedBodyId: moon.id,
      scannedBodyIds: [moon.id],
    });
    expect(establishBlocker(withMoon, moon.id)).toBeNull();
  });

  it('lists the three rules in order, each met once satisfied', () => {
    const { state, bodyId } = readyToEstablish('colony-rules-seed');
    const rules = colonyCriteria(state, bodyId);
    expect(rules.map((rule) => rule.id)).toEqual(['orbiting', 'no-colony', 'funds']);
    expect(rules.every((rule) => rule.met && rule.reason === null)).toBe(true);
  });

  it('a build left running in another system does not block a new one here', () => {
    const { state, bodyId } = readyToEstablish('colony-elsewhere-seed');
    const other = Object.values(state.universeBodies)
      .flat()
      .find((b) => b.systemId !== state.currentLocationId);
    if (!other) throw new Error('fixture lacks a body in another system');
    const busy: GameState = deepFreeze({
      ...state,
      colonyEstablishments: [
        { bodyId: other.id, progressSeconds: 0, establishedAtElapsedSeconds: 0 },
      ],
    });
    expect(colonyCriteria(busy, bodyId).every((rule) => rule.met)).toBe(true);
    expect(establishBlocker(busy, bodyId)).toBeNull();
  });
});

describe('colony status view', () => {
  it('reports none, an establishment, then an active colony with its profit to date', () => {
    const { state, bodyId } = readyToEstablish('colony-status-seed');
    expect(colonyStatusView(state, bodyId)).toEqual({ kind: 'none' });

    const building = advanceColonyBuild(handleEstablishColony(state, bodyId), 600);
    expect(colonyStatusView(building, bodyId)).toMatchObject({
      kind: 'establishing',
      tier: 1,
      finishable: true,
    });

    const active: GameState = {
      ...building,
      elapsedSeconds: building.elapsedSeconds + 7200,
      colonies: [
        {
          bodyId,
          profitSharePct: 4,
          establishedAtElapsedSeconds: building.elapsedSeconds,
          totalProfitCr: 321,
        },
      ],
      colonyEstablishments: [],
    };
    expect(colonyStatusView(active, bodyId)).toMatchObject({
      kind: 'active',
      profitSharePct: 4,
      totalProfitCr: 321,
      ageSeconds: 7200,
    });
  });
});

describe('colony status view payouts', () => {
  it('prices a build at the tier it has earned and at the next one', () => {
    const { state, bodyId } = readyToEstablish('colony-payout-seed');
    const building = advanceColonyBuild(handleEstablishColony(state, bodyId), 1800);
    const view = colonyStatusView(building, bodyId);
    if (view.kind !== 'establishing') throw new Error('expected a build under way');
    expect(view.tier).toBe(2);
    expect(view.hourlyPayoutCr).toBe(colonyPayoutAtTier(building, 2));
    expect(view.nextTier).toBe(3);
    expect(view.nextHourlyPayoutCr).toBe(colonyPayoutAtTier(building, 3));
    expect(view.nextHourlyPayoutCr).toBeGreaterThan(view.hourlyPayoutCr);
  });

  it('pays nothing at 0% and a whole number of credits at every tier', () => {
    const { state } = readyToEstablish('colony-payout-whole');
    expect(colonyPayoutAtTier(state, 0)).toBe(0);
    for (let tier = 1; tier <= COLONY_CONSTANTS.MAX_PROFIT_SHARE_PCT; tier += 1) {
      expect(Number.isInteger(colonyPayoutAtTier(state, tier))).toBe(true);
    }
  });

  it('has no next tier at the top, and an active colony pays what its tier prices', () => {
    const { state, bodyId } = readyToEstablish('colony-payout-top');
    const maxed = {
      ...handleEstablishColony(state, bodyId),
      colonyEstablishments: [
        {
          bodyId,
          progressSeconds: cumulativeTimeSeconds(COLONY_CONSTANTS.MAX_PROFIT_SHARE_PCT),
          establishedAtElapsedSeconds: 0,
        },
      ],
    };
    expect(colonyStatusView(maxed, bodyId)).toMatchObject({
      kind: 'establishing',
      tier: COLONY_CONSTANTS.MAX_PROFIT_SHARE_PCT,
      nextTier: null,
      nextHourlyPayoutCr: null,
    });
    const colony = { bodyId, profitSharePct: 6, establishedAtElapsedSeconds: 0, totalProfitCr: 0 };
    expect(colonyPayoutCreditsPerHour(colony, state)).toBe(colonyPayoutAtTier(state, 6));
  });
});

describe('remove colony', () => {
  function withColony(seed: string): { state: GameState; bodyId: string } {
    const { state, bodyId } = readyToEstablish(seed);
    const colony = {
      bodyId,
      profitSharePct: 3,
      establishedAtElapsedSeconds: 10,
      totalProfitCr: 40,
    };
    return { state: deepFreeze({ ...state, colonies: [colony] }), bodyId };
  }

  it('removes an active colony, ledgers it and refunds nothing', () => {
    const { state, bodyId } = withColony('colony-remove-seed');
    const removed = handleRemoveColony(state, bodyId);
    expect(removed.colonies).toEqual([]);
    expect(removed.credits).toBe(state.credits);
    expect(removed.financialLedger.at(-1)).toMatchObject({
      kind: 'COLONY_REMOVE',
      deltaCredits: 0,
    });
    expect(colonyStatusView(removed, bodyId).kind).toBe('none');
  });

  it('cancels a build under way', () => {
    const { state, bodyId } = readyToEstablish('colony-remove-seed');
    const building = handleEstablishColony(state, bodyId);
    expect(building.colonyEstablishments.map((b) => b.bodyId)).toEqual([bodyId]);
    const cancelled = handleRemoveColony(building, bodyId);
    expect(cancelled.colonyEstablishments).toEqual([]);
    expect(cancelled.financialLedger.at(-1)?.description).toContain('Cancelled');
    expect(cancelled.credits).toBe(building.credits);
  });

  it('a removed body can be settled again', () => {
    const { state, bodyId } = withColony('colony-remove-seed');
    const removed = handleRemoveColony(state, bodyId);
    expect(establishBlocker(removed, bodyId)).toBeNull();
  });

  it('leaves other colonies and an unrelated build alone', () => {
    const { state, bodyId } = withColony('colony-remove-seed');
    const other = { ...state.colonies[0], bodyId: 'elsewhere' };
    const build = {
      bodyId: 'building-elsewhere',
      progressSeconds: 5,
      establishedAtElapsedSeconds: 0,
    };
    const busy = { ...state, colonies: [...state.colonies, other], colonyEstablishments: [build] };
    const removed = handleRemoveColony(busy, bodyId);
    expect(removed.colonies.map((colony) => colony.bodyId)).toEqual(['elsewhere']);
    expect(removed.colonyEstablishments).toEqual([build]);
  });

  it('works from any phase, so a build left in another system can be cancelled', () => {
    const { state, bodyId } = readyToEstablish('colony-remove-seed');
    const building = handleEstablishColony(state, bodyId);
    const away = { ...building, gamePhase: 'IN_TRANSIT' as const, selectedBodyId: null };
    expect(handleRemoveColony(away, bodyId).colonyEstablishments).toEqual([]);
  });

  it('does nothing for a body with neither a colony nor a build, or after the game ends', () => {
    const { state, bodyId } = withColony('colony-remove-seed');
    expect(handleRemoveColony(state, 'no-such-body')).toBe(state);
    const ended = { ...state, gamePhase: 'END_GAME' as const };
    expect(handleRemoveColony(ended, bodyId)).toBe(ended);
  });
});

describe('colony economy', () => {
  const colonyAt = (profitSharePct: number) => ({
    bodyId: 'x',
    profitSharePct,
    establishedAtElapsedSeconds: 0,
    totalProfitCr: 0,
  });

  it('prices elements from the spaceports quotes, not the fallback', () => {
    const state = createInitialGameState('colony-economy-seed');
    const midpoints = Object.values(state.portMarkets).flatMap((listing) =>
      Object.values(listing).map((quote) => (quote.bid + quote.ask) / 2)
    );
    const mean = midpoints.reduce((sum, price) => sum + price, 0) / midpoints.length;
    expect(midpoints.length).toBeGreaterThan(0);
    expect(staticBaselineElementPrice(state)).toBeCloseTo(mean, 2);
    expect(staticBaselineElementPrice(state)).not.toBe(FALLBACK_STATIC_AVERAGE_CREDITS);
  });

  it('falls back to a constant price when no port quotes anything', () => {
    expect(staticBaselineElementPrice({ portMarkets: {} })).toBe(FALLBACK_STATIC_AVERAGE_CREDITS);
  });

  it('the minimum tier already out-earns the hourly maintenance bill', () => {
    const state = createInitialGameState('colony-economy-seed');
    const payout = colonyPayoutCreditsPerHour(
      colonyAt(COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT),
      state
    );
    expect(payout).toBeGreaterThan(HOURLY_MAINTENANCE_COST_CR);
  });

  it('a modest 3% colony repays its upfront cost within a game day', () => {
    const state = createInitialGameState('colony-economy-seed');
    const perHour = colonyPayoutCreditsPerHour(colonyAt(3), state);
    const hoursToRepay = COLONY_CONSTANTS.ESTABLISH_COST_CR / perHour;
    expect(hoursToRepay).toBeLessThan(24);
  });
});
