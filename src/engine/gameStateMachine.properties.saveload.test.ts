/**
 * (J) Save/load invariants.
 *
 * `SAVE_ROUTE_SLOT` followed by `LOAD_ROUTE_SLOT` restores the same route
 * (round-trip), leaving the rest of the state untouched; loading with no saved
 * course is a no-op.
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { gameReducer } from '@/game/gameReducer';
import { SAVED_COURSE_SLOT_ID } from './constants';
import { type GameState } from './gameStateMachine';
import { getDirectNeighborIds } from './starMapDiscovery';
import { deepFreeze } from '@/test/deepFreeze';
import { hub } from '@/test/gameFixtures';
import { fuzzRuns, fuzzSeed } from '@/test/fuzzBudget';

const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

describe('route slot round-trip', () => {
  it('SAVE_ROUTE_SLOT then LOAD_ROUTE_SLOT restores the same route', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.array(fc.integer({ min: 0, max: 8 }), { maxLength: 6 }),
        (seed, steps) => {
          let state: GameState = deepFreeze({
            ...hub(),
            gamePhase: 'STAR_SYSTEM_HUB',
            currentLocationId: 'sol',
            activeRoute: [],
          });
          for (const step of steps) {
            const neighbors = getDirectNeighborIds(state.currentLocationId, state.universeEdges);
            if (neighbors.length === 0) break;
            const target = neighbors[step % neighbors.length];
            const next = gameReducer(state, {
              type: 'PLOT_ROUTE_NODE',
              payload: { nodeId: target },
            });
            // Only keep accepted plots (a plot that fails leaves state unchanged).
            if (next.activeRoute.length === state.activeRoute.length) continue;
            state = deepFreeze(next);
          }
          if (state.activeRoute.length === 0) return;

          const saved = gameReducer(state, { type: 'SAVE_ROUTE_SLOT' });
          expect(saved.routeSlots[SAVED_COURSE_SLOT_ID]).toEqual(state.activeRoute);

          const loaded = gameReducer(saved, { type: 'LOAD_ROUTE_SLOT' });
          expect(loaded.activeRoute).toEqual(state.activeRoute);
          expect(loaded.currentLocationId).toBe(state.currentLocationId);
          expect(loaded.credits).toBe(state.credits);
        }
      ),
      fcOptions
    );
  });

  it('loading with no saved course leaves state unchanged', () => {
    const state = deepFreeze(hub());
    expect(gameReducer(state, { type: 'LOAD_ROUTE_SLOT' })).toBe(state);
  });
});
