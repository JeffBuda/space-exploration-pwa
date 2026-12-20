/**
 * (D) Mining invariants.
 *
 * - `miningCycleSeconds(symbol)` is positive and finite for every element
 *   symbol, and `0` for `null` (no element selected means no cycle).
 * - `advanceMiningTime` is additive: splitting a time span into two calls
 *   gives the same state as one call with the combined span (carry-over
 *   progress and produced units match exactly).
 * - `withDefaultMiningElement` is idempotent: defaulting twice equals
 *   defaulting once, and a state that already picked an element is untouched.
 * - Units produced are monotonic in elapsed seconds.
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { advanceMiningTime, miningCycleSeconds, withDefaultMiningElement } from './mining';
import { type GameState } from './gameStateMachine';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { miningState } from '@/test/gameFixtures';
import { fuzzRuns, fuzzSeed } from '@/test/fuzzBudget';

const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

describe('miningCycleSeconds', () => {
  it('is positive and finite for every element symbol, and 0 for null', () => {
    for (const element of ELEMENTS) {
      const duration = miningCycleSeconds(element.symbol);
      expect(Number.isFinite(duration) && duration > 0, `cycle for ${element.symbol}`).toBe(true);
    }
    expect(miningCycleSeconds(null)).toBe(0);
  });
});

describe('advanceMiningTime additivity', () => {
  it('splitting a time span yields the same state as one combined call', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ELEMENTS.map((element) => element.symbol)),
        fc.integer({ min: 0, max: 1800 }),
        fc.integer({ min: 0, max: 1800 }),
        (symbol, _a, _b) => {
          const start: GameState = deepFreeze(
            miningState({ miningElement: symbol, miningProgressSeconds: 0, cargo: {} })
          );
          const split = advanceMiningTime(advanceMiningTime(start, _a), _b);
          const whole = advanceMiningTime(start, _a + _b);
          expect(split).toEqual(whole);
        }
      ),
      fcOptions
    );
  });
});

describe('withDefaultMiningElement', () => {
  it('is idempotent and does not override a chosen element', () => {
    const state = deepFreeze(miningState({ miningElement: null }));
    const once = withDefaultMiningElement(state);
    const twice = withDefaultMiningElement(once);
    expect(twice).toEqual(once);

    const chosen = deepFreeze(miningState({ miningElement: 'Fe' }));
    expect(withDefaultMiningElement(chosen)).toBe(chosen);
  });
});

describe('mining output monotonicity', () => {
  it('units produced are monotonic in elapsed seconds', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ELEMENTS.map((element) => element.symbol)),
        fc.integer({ min: 0, max: 900 }),
        fc.integer({ min: 0, max: 900 }),
        (symbol, t1, t2) => {
          const start = deepFreeze(
            miningState({ miningElement: symbol, miningProgressSeconds: 0, cargo: {} })
          );
          const earlier = advanceMiningTime(start, Math.min(t1, t2));
          const later = advanceMiningTime(start, Math.max(t1, t2));
          expect(later.cargo[symbol] ?? 0).toBeGreaterThanOrEqual(earlier.cargo[symbol] ?? 0);
        }
      ),
      fcOptions
    );
  });
});
