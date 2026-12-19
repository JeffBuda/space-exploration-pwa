import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import oracle from '../../../../tests/pybot/golden/random.json';
import type { Span } from '../../ast/nodes';
import { lookup } from '../../../lib/records';
import { floatValue, intValue, listValue, rangeValue, type Value } from '../values';
import { seededRandom, type RandomState } from './mersenne';
import { runRandomFunction, type RandomResult } from './randomTable';

/**
 * Charter S2-5, the CPython oracle (L2; PB-049). For 200 seeds, 1,000 draws of each call match CPython 3.12 exactly;
 * shuffle and sample match for every size from 0 to 50, and sample from two larger populations, which take the set
 * strategy. Each (seed, call) pair is compared by the SHA-256 of its lines, which scripts/pybot/random_oracle.py wrote
 * from CPython: a float is its IEEE bits, an int its decimal text, a list its items.
 * Behaviours: the same call with the same seed gives the same lines, draw after draw, with the state threaded through.
 * Hostile: the seeds include ones above 2^32 (two key words) and near 2^53, the widest seeds PyBot can hold.
 * Oracle: tests/pybot/golden/random.json, from CPython 3.12. A mismatch names the seed and the call.
 */

const span: Span = { line: 1, col: 1, endLine: 1, endCol: 2 };
const DRAWS = 1000;
const CHOICES = [11, 22, 33, 44, 55, 66, 77];
const SEEDS = [
  ...Array.from({ length: 100 }, (_, index) => index),
  ...Array.from({ length: 100 }, (_, index) => (index + 1) * 2 ** 46 + index),
];

const oracleGroups: Readonly<Record<string, { readonly sha256: readonly string[] }>> =
  oracle.groups;

function floatBits(value: number): string {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  return view.getBigUint64(0).toString(16).padStart(16, '0');
}

/** One draw as one line, in the encoding scripts/pybot/random_oracle.py uses. */
function lineOf(value: Value): string {
  if (value.type === 'float') {
    return `f${floatBits(value.value)}`;
  }
  if (value.type === 'int') {
    return `i${value.value}`;
  }
  if (value.type === 'list') {
    return `l${value.items.map((item) => (item.type === 'int' ? String(item.value) : '?')).join(',')}`;
  }
  return '?';
}

function digestOf(lines: readonly string[]): string {
  return createHash('sha256')
    .update(`${lines.join('\n')}\n`, 'utf8')
    .digest('hex');
}

type Call = (state: RandomState) => RandomResult;

/** Runs the calls one after another on one state, as CPython's oracle does, and gives each call's line. */
function chain(start: RandomState, calls: readonly Call[]): readonly string[] {
  const lines: string[] = [];
  let state = start;
  for (const call of calls) {
    const outcome = call(state);
    lines.push(lineOf(outcome.updated ?? outcome.value));
    state = outcome.state;
  }
  return lines;
}

function outcomeOf(name: string, state: RandomState, args: readonly Value[]): RandomResult {
  const result = runRandomFunction(name, state, args, span);
  if (!result.ok) {
    throw new Error(`${name} faulted: ${result.error.message}`);
  }
  return result.value;
}

const listOf = (count: number): Value =>
  listValue(Array.from({ length: count }, (_, index) => intValue(index)));

const repeat = (count: number, call: Call): readonly Call[] =>
  Array.from({ length: count }, () => call);

const SIZES = Array.from({ length: 51 }, (_, size) => size);

/** The lines of one (seed, call) pair, in the order scripts/pybot/random_oracle.py writes them. */
const LINES: Readonly<Record<string, (seed: number) => readonly string[]>> = {
  random: (seed) =>
    chain(
      seededRandom(seed),
      repeat(DRAWS, (state) => outcomeOf('random.random', state, []))
    ),
  uniform: (seed) =>
    chain(
      seededRandom(seed),
      repeat(DRAWS, (state) =>
        outcomeOf('random.uniform', state, [intValue(-3), floatValue(10.25)])
      )
    ),
  randint: (seed) =>
    chain(
      seededRandom(seed),
      repeat(DRAWS, (state) => outcomeOf('random.randint', state, [intValue(-5), intValue(9)]))
    ),
  randrange: (seed) =>
    chain(
      seededRandom(seed),
      repeat(DRAWS, (state) =>
        outcomeOf('random.randrange', state, [intValue(3), intValue(1000), intValue(7)])
      )
    ),
  choice: (seed) =>
    chain(
      seededRandom(seed),
      repeat(DRAWS, (state) =>
        outcomeOf('random.choice', state, [listValue(CHOICES.map(intValue))])
      )
    ),
  shuffle: (seed) =>
    chain(
      seededRandom(seed),
      SIZES.map(
        (size) => (state: RandomState) => outcomeOf('random.shuffle', state, [listOf(size)])
      )
    ),
  sample: (seed) =>
    chain(
      seededRandom(seed),
      SIZES.flatMap((size) =>
        SIZES.slice(0, size + 1).map(
          (k) => (state: RandomState) =>
            outcomeOf('random.sample', state, [listOf(size), intValue(k)])
        )
      )
    ),
  sampleLarge: (seed) =>
    chain(
      seededRandom(seed),
      [100, 300].flatMap((size) =>
        SIZES.map(
          (k) => (state: RandomState) =>
            outcomeOf('random.sample', state, [rangeValue(0, size, 1), intValue(k)])
        )
      )
    ),
};

describe('the CPython oracle covers the charter seeds (L2)', () => {
  it('uses the 200 seeds that scripts/pybot/random_oracle.py committed', () => {
    expect(oracle.seeds).toEqual(SEEDS);
  });

  it('has one digest per seed for each call the oracle covers', () => {
    expect(Object.keys(oracleGroups).sort()).toEqual(Object.keys(LINES).sort());
    Object.keys(oracleGroups).forEach((call) =>
      expect(lookup(oracleGroups, call)?.sha256).toHaveLength(SEEDS.length)
    );
  });
});

/** Each call runs for 200 seeds, up to 265,000 calls for sample; the coverage run is several times slower than a plain run. */
const SWEEP_TIMEOUT_MS = 180_000;

describe('the calls match CPython exactly, for every seed (L2, PB-049)', () => {
  it.each(Object.keys(LINES))(
    "%s gives CPython's digest for each of the 200 seeds",
    (call) => {
      const generate = lookup(LINES, call);
      const digests = lookup(oracleGroups, call)?.sha256 ?? [];
      const mismatches =
        generate === undefined
          ? [call]
          : SEEDS.filter((seed, index) => digestOf(generate(seed)) !== digests[index]);
      expect(mismatches).toEqual([]);
    },
    SWEEP_TIMEOUT_MS
  );
});
