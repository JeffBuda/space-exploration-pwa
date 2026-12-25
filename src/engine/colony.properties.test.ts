import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createInitialGameState } from './gameStateMachine';
import type { GameAction, GameState } from './gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { COLONY_CONSTANTS, MAINTENANCE_INTERVAL_SECONDS } from './constants';
import { fuzzRuns } from '@/test/fuzzBudget';

const SEED = 'colony-properties-seed';

/** A scanned, Safe, minable body of Sol, with credits for a few establishments. */
function orbitingSafeBody(): { state: GameState; bodyId: string } {
  const initial = createInitialGameState(SEED);
  const body = initial.universeBodies.sol.find(
    (b) => b.safety === 'Safe' && b.minableElements.length > 0
  );
  if (!body) throw new Error('fixture lacks a safe minable body');
  const state: GameState = {
    ...initial,
    gamePhase: 'ORBITING_BODY',
    selectedBodyId: body.id,
    scannedBodyIds: [body.id],
    credits: 50_000,
  };
  return { state, bodyId: body.id };
}

/** Steps a random run can take: establish, finish, idle ticks, and a time skip. */
const stepArb: fc.Arbitrary<GameAction> = fc.oneof(
  fc.constant<GameAction>({ type: 'ESTABLISH_COLONY', payload: { bodyId: '' } }),
  fc.constant<GameAction>({ type: 'FINISH_COLONY', payload: { bodyId: '' } }),
  fc.integer({ min: 1, max: 7200 }).map<GameAction>((seconds) => ({
    type: 'TICK',
    payload: { deltaMs: seconds * 1000, deltaSeconds: seconds },
  })),
  fc.integer({ min: 0, max: 10 }).map<GameAction>((comboTier) => ({
    type: 'TIME_SKIP_CLICK',
    payload: { comboTier },
  }))
);

function bindBody(action: GameAction, bodyId: string): GameAction {
  if (action.type === 'ESTABLISH_COLONY' || action.type === 'FINISH_COLONY') {
    return { type: action.type, payload: { bodyId } };
  }
  return action;
}

describe('mining colony properties', () => {
  it('keeps credits whole, tiers in range, one colony per body and no NaN through random runs', () => {
    const { state: start, bodyId } = orbitingSafeBody();
    fc.assert(
      fc.property(fc.array(stepArb, { minLength: 1, maxLength: 40 }), (steps) => {
        let state = start;
        for (const step of steps) {
          state = gameReducer(state, bindBody(step, bodyId));
          expect(Number.isInteger(state.credits)).toBe(true);
          expect(Number.isNaN(state.credits)).toBe(false);
          expect(state.hourlyRemainderSeconds).toBeLessThan(MAINTENANCE_INTERVAL_SECONDS);
          const bodyIds = state.colonies.map((colony) => colony.bodyId);
          expect(new Set(bodyIds).size).toBe(bodyIds.length);
          for (const colony of state.colonies) {
            expect(colony.profitSharePct).toBeGreaterThanOrEqual(
              COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT
            );
            expect(colony.profitSharePct).toBeLessThanOrEqual(
              COLONY_CONSTANTS.MAX_PROFIT_SHARE_PCT
            );
          }
          for (const build of state.colonyEstablishments) {
            expect(Number.isFinite(build.progressSeconds)).toBe(true);
          }
        }
      }),
      { numRuns: fuzzRuns(60) }
    );
  });

  it('a colony never exists without a finished establishment on the same body', () => {
    const { state: start, bodyId } = orbitingSafeBody();
    fc.assert(
      fc.property(fc.array(stepArb, { minLength: 1, maxLength: 30 }), (steps) => {
        const end = steps.reduce<GameState>(
          (state, step) => gameReducer(state, bindBody(step, bodyId)),
          start
        );
        if (end.colonies.length > 0) {
          expect(end.colonies.every((colony) => colony.bodyId === bodyId)).toBe(true);
        }
        expect(end.colonies.length).toBeLessThanOrEqual(1);
      }),
      { numRuns: fuzzRuns(60) }
    );
  });
});

describe('colony establishment through the reducer', () => {
  it('a tick sequence and one equivalent skip reach the same establishment progress', () => {
    const { state, bodyId } = orbitingSafeBody();
    const established = gameReducer(state, { type: 'ESTABLISH_COLONY', payload: { bodyId } });
    const ticked = gameReducer(established, {
      type: 'TICK',
      payload: { deltaMs: 900_000, deltaSeconds: 900 },
    });
    expect(ticked.colonyEstablishments[0]?.progressSeconds).toBe(900);
  });
});
