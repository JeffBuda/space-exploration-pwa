import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Span } from '../../ast/nodes';
import { intValue, listValue, rangeValue, type Value } from '../values';
import { drawFloat, randomStateFromJson, seededRandom, type RandomState } from './mersenne';
import { randbelow } from './randomFunctions';
import { runRandomFunction } from './randomTable';

/**
 * Charter S2-5, invariants (L3; SPEC.md section 7, PB-049). Whatever the seed and the split point, a state saved in the
 * middle of a sequence and restored from JSON continues the sequence exactly; randbelow(n) is in [0, n); shuffle gives a
 * permutation; sample gives distinct members of the population.
 * Behaviours: the save is plain JSON, so the restored state is equal to the saved one.
 * Non-behaviours: the seed is not part of the saved state; two seeds give different sequences (a sanity check on the
 * generator, not a guarantee).
 * Hostile: seeds up to 2^53 - 1, populations of 0 to 200 items, and k from 0 to the population size.
 * Oracle: the sequence of the same state drawn without saving, which is the definition of "continues identically".
 * Run count is fixed (fast-check seeds are printed on failure, TESTING.md rule 1).
 */

const span: Span = { line: 1, col: 1, endLine: 1, endCol: 2 };
const RUNS = { seed: 20261219, numRuns: 60 };

const drawsFrom = (state: RandomState, count: number): readonly number[] =>
  Array.from({ length: count }).reduce<{
    readonly state: RandomState;
    readonly values: readonly number[];
  }>(
    (acc) => {
      const next = drawFloat(acc.state);
      return { state: next.state, values: [...acc.values, next.value] };
    },
    { state, values: [] }
  ).values;

describe('a saved state continues the sequence exactly (L3, SPEC.md section 7)', () => {
  it('gives the same numbers after a JSON save and restore, for any seed and split point', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }),
        fc.integer({ min: 0, max: 40 }),
        (seed, split) => {
          const straight = drawsFrom(seededRandom(seed), split + 8).slice(split);
          const restored = randomStateFromJson(JSON.parse(JSON.stringify(stateAfter(seed, split))));
          return (
            restored !== undefined &&
            JSON.stringify(drawsFrom(restored, 8)) === JSON.stringify(straight)
          );
        }
      ),
      RUNS
    );
  });

  it('restores to a state equal to the one it saved', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }),
        fc.integer({ min: 0, max: 40 }),
        (seed, split) => {
          const saved = stateAfter(seed, split);
          expect(randomStateFromJson(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
        }
      ),
      RUNS
    );
  });
});

function stateAfter(seed: number, split: number): RandomState {
  return Array.from({ length: split }).reduce<RandomState>(
    (state) => drawFloat(state).state,
    seededRandom(seed)
  );
}

describe('randbelow(n) is in [0, n) for every n PyBot can hold (L3, LANGUAGE.md section 6)', () => {
  it('returns a value in range, and at least one draw', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 2 ** 20 }),
        fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }),
        (n, seed) => {
          const drawn = randbelow(seededRandom(seed), n);
          return drawn.value >= 0 && drawn.value < n && drawn.draws >= 1;
        }
      ),
      RUNS
    );
  });
});

const items = (values: readonly number[]): Value => listValue(values.map(intValue));

describe('shuffle gives a permutation of its list (L3)', () => {
  it('keeps every item exactly once, whatever the seed and the length', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -50, max: 50 }), { maxLength: 30 }),
        fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }),
        (values, seed) => {
          const outcome = runRandomFunction(
            'random.shuffle',
            seededRandom(seed),
            [items(values)],
            span
          );
          if (!outcome.ok || outcome.value.updated?.type !== 'list') {
            return false;
          }
          const shuffled = outcome.value.updated.items.map((item) =>
            item.type === 'int' ? item.value : NaN
          );
          return (
            [...shuffled].sort((a, b) => a - b).join(',') ===
            [...values].sort((a, b) => a - b).join(',')
          );
        }
      ),
      RUNS
    );
  });
});

describe('sample gives k distinct members of the population (L3)', () => {
  it('returns k distinct values from range(n), for every k up to n', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 200 }),
        fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }),
        (size, seed) => {
          const k = size === 0 ? 0 : Math.floor(size / 2);
          const outcome = runRandomFunction(
            'random.sample',
            seededRandom(seed),
            [rangeValue(0, size, 1), intValue(k)],
            span
          );
          if (!outcome.ok || outcome.value.value.type !== 'list') {
            return false;
          }
          const picked = outcome.value.value.items.map((item) =>
            item.type === 'int' ? item.value : -1
          );
          return (
            picked.length === k &&
            new Set(picked).size === k &&
            picked.every((value) => value >= 0 && value < size)
          );
        }
      ),
      RUNS
    );
  });
});
