/**
 * Property-based fuzzing (fast-check) for the pure mining cycle helpers (`mining.ts`).
 *
 * Extends the existing exactness tests in `gameStateMachine.properties.test.ts` with
 * randomized carry-over bounds, energy-cost bounds and monotonicity:
 *
 *  - `advanceMiningTime` never throws and never mutates its input (inputs are
 *    `deepFreeze`d)
 *  - carry-over progress stays within `[0, cycleDuration)` after any elapsed span
 *  - units produced are monotonic in elapsed seconds
 *  - non-positive seconds return the state unchanged (reference equality)
 *  - `miningCycleSeconds` is positive and finite for every element symbol, `0` for `null`
 *  - `withDefaultMiningElement` is idempotent and never overrides a chosen element
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`. Seeded via
 * `FUZZ_SEED` for reproducible counterexamples.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { advanceMiningTime, miningCycleSeconds, withDefaultMiningElement } from './mining';
import { type GameState } from './gameStateMachine';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { miningState } from '@/test/gameFixtures';
import { TIMER_EPSILON } from './clock';
import { fuzzRuns, fuzzSeed } from '@/test/fuzzBudget';

const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

const symbolArb = fc.constantFrom(...ELEMENTS.map((element) => element.symbol));

function landedState(symbol: string): GameState {
  return deepFreeze(miningState({ miningElement: symbol, miningProgressSeconds: 0, cargo: {} }));
}

describe('advanceMiningTime fuzz', () => {
  it('carry-over progress stays within [0, cycle duration) and units are exact', () => {
    fc.assert(
      fc.property(symbolArb, fc.integer({ min: 0, max: 3 * 86_400 }), (symbol, seconds) => {
        const state = landedState(symbol);
        const duration = miningCycleSeconds(symbol);
        if (duration === 0) return;
        const next = advanceMiningTime(state, seconds);
        expect(next.miningProgressSeconds).toBeGreaterThanOrEqual(0);
        expect(next.miningProgressSeconds).toBeLessThan(duration);
        const expectedCycles = Math.floor((seconds + TIMER_EPSILON) / duration);
        const units = next.cargo[symbol] ?? 0;
        expect(units).toBe(expectedCycles);
      }),
      fcOptions
    );
  });

  it('units produced are monotonic in elapsed seconds', () => {
    fc.assert(
      fc.property(
        symbolArb,
        fc.integer({ min: 0, max: 3600 }),
        fc.integer({ min: 0, max: 3600 }),
        (symbol, a, b) => {
          const shorter = Math.min(a, b);
          const longer = Math.max(a, b);
          const state = landedState(symbol);
          const unitsShorter = advanceMiningTime(state, shorter).cargo[symbol] ?? 0;
          const unitsLonger = advanceMiningTime(state, longer).cargo[symbol] ?? 0;
          expect(unitsLonger).toBeGreaterThanOrEqual(unitsShorter);
        }
      ),
      fcOptions
    );
  });

  it('non-positive seconds return the state unchanged', () => {
    fc.assert(
      fc.property(symbolArb, fc.integer({ min: -3600, max: 0 }), (symbol, seconds) => {
        const state = landedState(symbol);
        expect(advanceMiningTime(state, seconds)).toBe(state);
      }),
      fcOptions
    );
  });
});

describe('miningCycleSeconds fuzz', () => {
  it('is positive and finite for every element symbol and 0 for null', () => {
    fc.assert(
      fc.property(symbolArb, (symbol) => {
        const duration = miningCycleSeconds(symbol);
        expect(Number.isFinite(duration) && duration > 0).toBe(true);
      }),
      fcOptions
    );
    expect(miningCycleSeconds(null)).toBe(0);
  });
});

describe('withDefaultMiningElement fuzz', () => {
  it('is idempotent and never overrides a chosen element', () => {
    fc.assert(
      fc.property(symbolArb, fc.string({ minLength: 1, maxLength: 10 }), (symbol, chosen) => {
        const state = deepFreeze(
          miningState({ miningElement: chosen, miningProgressSeconds: 123 })
        );
        const first = withDefaultMiningElement(state);
        const second = withDefaultMiningElement(first);
        expect(second).toEqual(first);
        // A state that already picked an element is untouched (progress preserved).
        expect(second.miningElement).toBe(chosen);
        expect(second.miningProgressSeconds).toBe(123);
      }),
      fcOptions
    );
  });
});
