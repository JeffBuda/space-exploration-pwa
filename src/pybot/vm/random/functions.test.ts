import { describe, expect, it } from 'vitest';
import type { Span } from '../../ast/nodes';
import type { ErrorKind } from '../errors';
import {
  dictValue,
  floatValue,
  intValue,
  listValue,
  rangeValue,
  strValue,
  tupleValue,
  type Value,
} from '../values';
import { seededRandom, type RandomState } from './mersenne';
import { runRandomFunction } from './randomTable';

/**
 * Charter S2-5, each function (L1; LANGUAGE.md section 6, PB-049). Every call returns the value CPython 3.12 returns
 * for the same seed and the same state, and every error is the kind CPython raises.
 * Behaviours: random, uniform (ints and floats mixed), randint, randrange with a step, choice on a list, tuple, str or
 * range, shuffle as an in-place change of its list, and sample from a range (pool and set strategies).
 * Non-behaviours: bool arguments are ints; a float where an int is needed is a TypeError, not a rounding.
 * Hostile: empty choice, empty randrange, a zero step, k too big, k a float, a tuple to shuffle, a dict to choose from,
 * the wrong number of arguments, and a randint whose top value overflows the int range.
 * Oracle: values printed by CPython 3.12.10 from random.Random(seed), and CPython's exception kinds.
 */

const span: Span = { line: 3, col: 5, endLine: 3, endCol: 20 };

const threadRun = (
  state: RandomState,
  name: string,
  args: readonly Value[]
): { readonly value: Value; readonly state: RandomState } => {
  const outcome = runRandomFunction(name, state, args, span);
  if (!outcome.ok) {
    throw new Error(`${name} faulted: ${outcome.error.message}`);
  }
  return { value: outcome.value.value, state: outcome.value.state };
};

/** Runs a sequence of calls on one state and returns each result, as a script would read them in order. */
function sequence(
  seed: number,
  calls: readonly (readonly [string, readonly Value[]])[]
): readonly Value[] {
  return calls.reduce<{ readonly state: RandomState; readonly values: readonly Value[] }>(
    (acc, [name, args]) => {
      const next = threadRun(acc.state, name, args);
      return { state: next.state, values: [...acc.values, next.value] };
    },
    { state: seededRandom(seed), values: [] }
  ).values;
}

const faultOf = (
  name: string,
  args: readonly Value[],
  seed = 0
): { readonly kind: ErrorKind; readonly message: string } => {
  const outcome = runRandomFunction(name, seededRandom(seed), args, span);
  if (outcome.ok) {
    throw new Error(`${name} should have faulted`);
  }
  return { kind: outcome.error.kind, message: outcome.error.message };
};

const ints = (values: readonly number[]): Value => listValue(values.map(intValue));

describe('random() is CPython random.random()', () => {
  it('gives CPython values for seed 0, one after another', () => {
    expect(
      sequence(0, [
        ['random.random', []],
        ['random.random', []],
      ])
    ).toEqual([floatValue(0.8444218515250481), floatValue(0.7579544029403025)]);
  });
});

describe('uniform(a, b) is a + (b - a) * random()', () => {
  it('gives CPython uniform(2, 5) for seed 3', () => {
    expect(sequence(3, [['random.uniform', [intValue(2), intValue(5)]]])).toEqual([
      floatValue(2.7138938812756743),
    ]);
  });

  it('gives CPython uniform(1, 2.5) for seed 0, mixing an int and a float', () => {
    expect(sequence(0, [['random.uniform', [intValue(1), floatValue(2.5)]]])).toEqual([
      floatValue(2.266632777287572),
    ]);
  });
});

describe('randint(a, b) and randrange(...) draw CPython integers', () => {
  it('gives CPython randint(1, 6) for seed 0, five draws in a row', () => {
    const draws = sequence(
      0,
      Array.from({ length: 5 }, () => ['random.randint', [intValue(1), intValue(6)]] as const)
    );
    expect(draws).toEqual([4, 4, 1, 3, 5].map(intValue));
  });

  it('gives CPython randrange(10, 1, -3) for seed 5, six draws in a row', () => {
    const draws = sequence(
      5,
      Array.from(
        { length: 6 },
        () => ['random.randrange', [intValue(10), intValue(1), intValue(-3)]] as const
      )
    );
    expect(draws).toEqual([4, 7, 4, 7, 4, 4].map(intValue));
  });

  it('gives CPython randrange(0, 2**53 - 1) for seed 5, the widest range PyBot holds', () => {
    expect(
      sequence(5, [['random.randrange', [intValue(0), intValue(Number.MAX_SAFE_INTEGER)]]])
    ).toEqual([intValue(2300846720580677)]);
  });

  it('gives 1 for randint(True, 1), because a bool is an int', () => {
    const outcome = sequence(0, [['random.randint', [{ type: 'bool', value: true }, intValue(1)]]]);
    expect(outcome).toEqual([intValue(1)]);
  });
});

describe('randrange with a step counts the members CPython counts', () => {
  it('gives CPython randrange(0, 21, 7) for seed 0, whose width is an exact multiple of the step', () => {
    const draws = sequence(
      0,
      Array.from(
        { length: 6 },
        () => ['random.randrange', [intValue(0), intValue(21), intValue(7)]] as const
      )
    );
    expect(draws).toEqual([7, 7, 0, 7, 14, 7].map(intValue));
  });
});

describe('choice(seq) picks one element of a list, tuple, str or range', () => {
  it('gives CPython choice([5, 6, 7, 8, 9]) for seed 0', () => {
    expect(sequence(0, [['random.choice', [ints([5, 6, 7, 8, 9])]]])).toEqual([intValue(8)]);
  });

  it('picks a character of a str, as CPython does', () => {
    expect(sequence(9, [['random.choice', [strValue('abcdef')]]])).toEqual([strValue('d')]);
  });

  it('picks from a tuple and from a range, after the str draw, as CPython does', () => {
    const calls = [
      ['random.choice', [strValue('abcdef')]],
      ['random.choice', [tupleValue([intValue(1), intValue(2), intValue(3)])]],
      ['random.choice', [rangeValue(0, 100, 1)]],
    ] as const;
    expect(sequence(9, calls)).toEqual([strValue('d'), intValue(3), intValue(47)]);
  });
});

describe('shuffle(list) changes its list in place, as CPython does', () => {
  it('returns the list CPython shuffles for seed 0, and None', () => {
    const outcome = runRandomFunction(
      'random.shuffle',
      seededRandom(0),
      [ints([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])],
      span
    );
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.value.updated).toEqual(ints([8, 9, 2, 6, 4, 5, 3, 1, 10, 7]));
      expect(outcome.value.value).toEqual({ type: 'None' });
    }
  });

  it('leaves a list of one or zero items alone, drawing nothing', () => {
    const outcome = runRandomFunction('random.shuffle', seededRandom(0), [ints([4])], span);
    expect(outcome.ok && outcome.value.draws).toBe(0);
    expect(outcome.ok && outcome.value.updated).toEqual(ints([4]));
  });
});

describe('sample(population, k) returns k members in CPython order', () => {
  it('gives CPython sample(range(10), 3) for seed 7 (pool strategy)', () => {
    expect(sequence(7, [['random.sample', [rangeValue(0, 10, 1), intValue(3)]]])).toEqual([
      ints([5, 2, 6]),
    ]);
  });

  it('gives CPython sample(range(300), 5) for seed 3 (set strategy)', () => {
    expect(sequence(3, [['random.sample', [rangeValue(0, 300, 1), intValue(5)]]])).toEqual([
      ints([121, 278, 66, 189, 242]),
    ]);
  });

  it('draws nothing for k = 0', () => {
    const outcome = runRandomFunction(
      'random.sample',
      seededRandom(0),
      [rangeValue(0, 9, 1), intValue(0)],
      span
    );
    expect(outcome.ok && outcome.value.draws).toBe(0);
  });
});

describe('a call that CPython refuses raises the same kind of fault', () => {
  it('raises IndexError for choice of an empty list', () => {
    expect(faultOf('random.choice', [ints([])])).toEqual({
      kind: 'IndexError',
      message: 'Cannot choose from an empty sequence',
    });
  });

  it('raises ValueError for randrange on an empty range', () => {
    expect(faultOf('random.randrange', [intValue(5), intValue(5)]).kind).toBe('ValueError');
  });

  it('raises ValueError for a zero step', () => {
    expect(faultOf('random.randrange', [intValue(0), intValue(10), intValue(0)]).kind).toBe(
      'ValueError'
    );
  });

  it('raises TypeError for a float where randint wants an integer', () => {
    expect(faultOf('random.randint', [floatValue(1), intValue(6)]).kind).toBe('TypeError');
  });

  it('raises ValueError for k larger than the population, and for a negative k', () => {
    expect(faultOf('random.sample', [ints([1, 2]), intValue(3)]).kind).toBe('ValueError');
    expect(faultOf('random.sample', [ints([1, 2]), intValue(-1)]).kind).toBe('ValueError');
  });

  it('raises TypeError for a float k that is in range, as CPython fails to repeat a list by a float', () => {
    expect(faultOf('random.sample', [ints([1, 2, 3]), floatValue(2)]).kind).toBe('TypeError');
  });

  it('raises TypeError for shuffle of a tuple with two or more items', () => {
    expect(faultOf('random.shuffle', [tupleValue([intValue(1), intValue(2)])]).kind).toBe(
      'TypeError'
    );
  });

  it('lets shuffle of a one-item tuple pass, since CPython has nothing to swap', () => {
    const outcome = runRandomFunction(
      'random.shuffle',
      seededRandom(0),
      [tupleValue([intValue(1)])],
      span
    );
    expect(outcome.ok && outcome.value.updated).toBeUndefined();
  });

  it('raises TypeError for choice of a dict, which PyBot does not choose from', () => {
    expect(faultOf('random.choice', [dictValue(new Map())]).kind).toBe('TypeError');
  });

  it('raises TypeError for sample of a dict, which is not a sequence', () => {
    expect(faultOf('random.sample', [dictValue(new Map()), intValue(0)]).kind).toBe('TypeError');
  });

  it('raises TypeError for the wrong number of arguments', () => {
    expect(faultOf('random.random', [intValue(1)]).kind).toBe('TypeError');
    expect(faultOf('random.uniform', [intValue(1)]).kind).toBe('TypeError');
  });

  it('raises OverflowError when randint would need 2^53, which PyBot cannot hold', () => {
    expect(faultOf('random.randint', [intValue(0), intValue(Number.MAX_SAFE_INTEGER)]).kind).toBe(
      'OverflowError'
    );
  });
});
