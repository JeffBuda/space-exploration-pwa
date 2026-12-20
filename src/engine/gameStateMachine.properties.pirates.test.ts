/**
 * (E) Pirate invariants.
 *
 * - `computePirateToll` returns non-negative integer units per symbol, takes
 *   no more units than the hold holds, is deterministic, and returns `{}` for
 *   an empty hold.
 * - `findLaneEdge` returns an edge only for an adjacent pair of nodes, and
 *   finds the edge for every adjacent pair.
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createInitialGameState } from './gameStateMachine';
import { computePirateToll, findLaneEdge } from './pirates';
import { deepFreeze } from '@/test/deepFreeze';
import { ELEMENTS } from '@/lib/elements';
import { fuzzRuns, fuzzSeed } from '@/test/fuzzBudget';

const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

const cargoArb = fc
  .array(
    fc.tuple(
      fc.constantFrom(...ELEMENTS.map((element) => element.symbol)),
      fc.integer({ min: 0, max: 50 })
    ),
    { maxLength: 8 }
  )
  .map((entries) => {
    const cargo: Record<string, number> = {};
    for (const [symbol, qty] of entries) {
      cargo[symbol] = (cargo[symbol] ?? 0) + qty;
    }
    return cargo;
  });

describe('computePirateToll', () => {
  it('takes non-negative integer units, never more than the hold, deterministically, and {} for an empty hold', () => {
    fc.assert(
      fc.property(cargoArb, (cargo) => {
        const frozen = deepFreeze(cargo);
        const toll = computePirateToll(frozen);
        expect(computePirateToll(frozen)).toEqual(toll); // deterministic

        let taken = 0;
        for (const [symbol, units] of Object.entries(toll)) {
          expect(Number.isInteger(units) && units >= 0, `toll for ${symbol}`).toBe(true);
          expect(units).toBeLessThanOrEqual(frozen[symbol] ?? 0);
          taken += units;
        }
        const totalUnits = Object.values(frozen).reduce((sum, qty) => sum + qty, 0);
        expect(taken, 'total taken <= total held').toBeLessThanOrEqual(totalUnits);
        if (totalUnits === 0) {
          expect(toll).toEqual({});
        }
      }),
      fcOptions
    );
  });
});

describe('findLaneEdge', () => {
  it('returns an edge only for an adjacent pair of nodes', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.integer({ min: 0, max: 16 }),
        fc.integer({ min: 0, max: 16 }),
        (seed, i, j) => {
          const state = createInitialGameState(seed);
          const edges = state.universeEdges;
          const nodeIds = Object.keys(state.universeNodes);
          const a = nodeIds[i % nodeIds.length];
          const b = nodeIds[j % nodeIds.length];
          const edge = findLaneEdge(edges, a, b);
          if (edge === undefined) return;
          expect(
            (edge.sourceId === a && edge.targetId === b) ||
              (edge.sourceId === b && edge.targetId === a)
          ).toBe(true);
        }
      ),
      fcOptions
    );
  });

  it('finds the edge for every adjacent pair, in either direction', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.integer({ min: 0, max: 64 }),
        (seed, i) => {
          const state = createInitialGameState(seed);
          const edges = state.universeEdges;
          if (edges.length === 0) return;
          const edge = edges[i % edges.length];
          expect(findLaneEdge(edges, edge.sourceId, edge.targetId)).toBeDefined();
          expect(findLaneEdge(edges, edge.targetId, edge.sourceId)).toBeDefined();
        }
      ),
      fcOptions
    );
  });
});
