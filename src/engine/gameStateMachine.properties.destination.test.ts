/**
 * (K) Destination lock.
 *
 * While the ship is underway, no sequence of actions changes the origin or the
 * destination of the leg in flight. Planned stops may still be edited; they never
 * alter that leg.
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { gameReducer } from '@/game/gameReducer';
import { createInitialGameState, type GameAction, type GameState } from './gameStateMachine';
import { deepFreeze } from '@/test/deepFreeze';
import { PROPERTY_RUNS } from '@/test/propertyBudget';

const FUZZ_SEED = Number(process.env.FUZZ_SEED ?? 20261209);
const fcOptions = { numRuns: PROPERTY_RUNS, seed: FUZZ_SEED } as const;

function underwayFixture(): { state: GameState; origin: string; destination: string } {
  const base = createInitialGameState('destination-lock');
  const origin = base.currentLocationId;
  const lane = base.universeEdges.find((e) => e.sourceId === origin || e.targetId === origin);
  if (!lane) throw new Error('fixture needs a lane out of the start system');
  const destination = lane.sourceId === origin ? lane.targetId : lane.sourceId;
  const state: GameState = deepFreeze({
    ...base,
    gamePhase: 'IN_TRANSIT',
    activeRoute: [],
    activeHop: {
      fromNodeId: origin,
      toNodeId: destination,
      remainingSeconds: 600,
      totalSeconds: 600,
      energyCost: 1,
    },
  });
  return { state, origin, destination };
}

const { state: underway, origin, destination } = underwayFixture();
const nodeIds = Object.keys(underway.universeNodes);

const anyAction: fc.Arbitrary<GameAction> = fc.oneof(
  fc.constantFrom(...nodeIds).map((nodeId) => ({ type: 'PLOT_ROUTE_NODE', payload: { nodeId } })),
  fc.constantFrom(...nodeIds).map((nodeId) => ({ type: 'TAP_ROUTE_NODE', payload: { nodeId } })),
  fc.constant({ type: 'CLEAR_ROUTE' }),
  fc.constant({ type: 'SAVE_ROUTE_SLOT' }),
  fc.constant({ type: 'LOAD_ROUTE_SLOT' }),
  fc.constant({ type: 'ENGAGE_WARP', payload: { firstLegEnergyCost: 1, firstLegSeconds: 60 } }),
  fc.integer({ min: 1, max: 30 }).map((seconds) => ({
    type: 'TICK',
    payload: { deltaMs: seconds * 1000, deltaSeconds: seconds },
  }))
) as fc.Arbitrary<GameAction>;

describe('destination lock while underway', () => {
  it('no action sequence changes the origin or destination of the leg in flight', () => {
    fc.assert(
      fc.property(fc.array(anyAction, { minLength: 1, maxLength: 40 }), (actions) => {
        let state = underway;
        for (const action of actions) {
          const next = gameReducer(state, action);
          if (state.gamePhase === 'IN_TRANSIT' && next.gamePhase === 'IN_TRANSIT') {
            expect(next.activeHop?.fromNodeId).toBe(origin);
            expect(next.activeHop?.toNodeId).toBe(destination);
            expect(next.currentLocationId).toBe(origin);
          }
          state = next;
        }
      }),
      fcOptions
    );
  });
});
