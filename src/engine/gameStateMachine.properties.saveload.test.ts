/**
 * (J) Save/load invariants.
 *
 * `SAVE_ROUTE_SLOT` followed by `LOAD_ROUTE_SLOT` restores the same route
 * (round-trip), leaving the rest of the state untouched; loading an unknown
 * slot is a no-op.
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { gameReducer } from '@/game/gameReducer';
import { type GameState } from './gameStateMachine';
import { getDirectNeighborIds } from './starMapDiscovery';
import { deepFreeze } from '@/test/deepFreeze';
import { hub } from '@/test/gameFixtures';

const NUM_RUNS = 200;
const FUZZ_SEED = Number(process.env.FUZZ_SEED ?? 20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;
const SLOT_ID = 'slot-properties';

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

          const saved = gameReducer(state, {
            type: 'SAVE_ROUTE_SLOT',
            payload: { slotId: SLOT_ID },
          });
          expect(saved.routeSlots[SLOT_ID]).toEqual(state.activeRoute);

          const loaded = gameReducer(saved, {
            type: 'LOAD_ROUTE_SLOT',
            payload: { slotId: SLOT_ID },
          });
          expect(loaded.activeRoute).toEqual(state.activeRoute);
          expect(loaded.currentLocationId).toBe(state.currentLocationId);
          expect(loaded.credits).toBe(state.credits);
        }
      ),
      fcOptions
    );
  });

  it('loading an unknown slot leaves state unchanged', () => {
    const state = deepFreeze(hub());
    const next = gameReducer(state, {
      type: 'LOAD_ROUTE_SLOT',
      payload: { slotId: 'no-such-slot' },
    });
    expect(next).toBe(state);
  });
});
