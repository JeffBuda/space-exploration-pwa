/**
 * (K) Seed invariants.
 *
 * - `createInitialGameState(seed)` is deterministic: two calls with the same
 *   seed give an equal state (toEqual).
 * - Over a bounded set of seed pairs, a clear majority of different seeds
 *   produce different universes (node positions and hyperlanes are seeded).
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`.
 *
 * Slow (over 120 s under load): runs only with RUN_SLOW_TESTS=1 (see vite.config.ts).
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createInitialGameState, type GameState } from './gameStateMachine';
import { fuzzRuns, fuzzSeed, fuzzTimeout } from '@/test/fuzzBudget';

const FUZZ_SEED = fuzzSeed(20261209);
// Universe generation is the expensive part; fewer runs keep each test under
// the per-test timeout, especially under v8 coverage instrumentation.
// Alone these take about 20 s; under verify's parallel coverage run they exceed 120 s.
const SLOW_TEST_TIMEOUT_MS = fuzzTimeout(300_000);
const seedFcOptions = { numRuns: fuzzRuns(80), seed: FUZZ_SEED } as const;

function universeFingerprint(state: GameState): string {
  return JSON.stringify({
    nodes: Object.values(state.universeNodes).map((node) => ({
      id: node.id,
      x: node.x,
      y: node.y,
    })),
    edges: state.universeEdges.map((edge) => ({
      sourceId: edge.sourceId,
      targetId: edge.targetId,
      distanceLY: edge.distanceLY,
    })),
  });
}

describe('seed determinism', () => {
  it(
    'createInitialGameState is deterministic for the same seed',
    { timeout: SLOW_TEST_TIMEOUT_MS },
    () => {
      fc.assert(
        fc.property(fc.string({ minLength: 1, maxLength: 32 }), (seed) => {
          expect(createInitialGameState(seed)).toEqual(createInitialGameState(seed));
        }),
        seedFcOptions
      );
    }
  );

  it('most different seeds produce different universes', { timeout: SLOW_TEST_TIMEOUT_MS }, () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ minLength: 1, maxLength: 16 }), { minLength: 20, maxLength: 20 }),
        (seeds) => {
          let compared = 0;
          let different = 0;
          for (let i = 1; i < seeds.length; i++) {
            if (seeds[i] === seeds[i - 1]) continue;
            compared += 1;
            if (
              universeFingerprint(createInitialGameState(seeds[i - 1])) !==
              universeFingerprint(createInitialGameState(seeds[i]))
            ) {
              different += 1;
            }
          }
          if (compared === 0) return;
          expect(different / compared).toBeGreaterThanOrEqual(0.9);
        }
      ),
      { numRuns: fuzzRuns(50), seed: FUZZ_SEED } as const
    );
  });
});
