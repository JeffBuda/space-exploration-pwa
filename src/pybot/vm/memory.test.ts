import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Span } from '../ast/nodes';
import { PYBOT_LIMITS } from '../limits';
import { measureMemory } from './memory';
import type { PyError } from './errors';
import { formatFloat } from './floatFormat';
import {
  NONE,
  dictValue,
  floatValue,
  intValue,
  iteratorValue,
  listValue,
  rangeValue,
  strValue,
  tupleValue,
  viewValue,
  boolValue,
  type Value,
} from './values';

/**
 * Charter S2-6 (LANGUAGE.md section 7, SPEC.md section 6, PB-051): memory holds only None, bool, int, finite float, str,
 * list and dict with str keys. Anything else is a MemoryTypeError at the store. The serialised size is measured in
 * bytes, and a value that would pass 64 KB is a MemoryLimit. The measure is bounded: a value that shares one list
 * thousands of times cannot make the measure visit more than the cap.
 * Hostile: every non-JSON kind, a NaN and an infinity, an int-keyed dict, a bad value nested deep inside a list, and a
 * shared-structure bomb.
 * Oracle: JSON.stringify of the same tree (keys that JSON does not reorder), counted in UTF-8 bytes; the CPython text of
 * a float, which formatFloat already pins.
 */

const span: Span = { line: 4, col: 9, endLine: 4, endCol: 20 };
const cap = PYBOT_LIMITS.memoryBytes;

function bytesOf(value: Value, budget = cap) {
  const measured = measureMemory(value, span, budget);
  expect(measured.ok, measured.ok ? '' : measured.error.message).toBe(true);
  if (!measured.ok) {
    throw new Error('unreachable: the assertion above failed');
  }
  return measured.bytes;
}

function faultOf(value: Value): PyError {
  const measured = measureMemory(value, span, cap);
  expect(measured.ok, 'the value should be refused').toBe(false);
  if (measured.ok) {
    throw new Error('unreachable: the assertion above failed');
  }
  return measured.error;
}

function dictOf(pairs: readonly (readonly [string, Value])[]): Value {
  return dictValue(new Map(pairs));
}

/** The JSON-shaped copy of a memory value, for the oracle; floats are left out of the property (their text is formatFloat's). */
function plainOf(value: Value): unknown {
  if (value.type === 'None') {
    return null;
  }
  if (value.type === 'bool' || value.type === 'int' || value.type === 'str') {
    return value.value;
  }
  if (value.type === 'list') {
    return value.items.map(plainOf);
  }
  if (value.type === 'dict') {
    return Object.fromEntries(
      [...value.entries].map(([key, item]) => [String(key), plainOf(item)])
    );
  }
  throw new Error(`no JSON form for ${value.type}`);
}

const jsonValue = (depth: number): fc.Arbitrary<Value> => {
  const leaf = fc.oneof(
    fc.constant(NONE),
    fc.boolean().map(boolValue),
    fc.integer({ min: -(2 ** 53) + 1, max: 2 ** 53 - 1 }).map(intValue),
    fc.string({ unit: 'binary', maxLength: 12 }).map(strValue)
  );
  if (depth <= 0) {
    return leaf;
  }
  const inner = jsonValue(depth - 1);
  return fc.oneof(
    leaf,
    fc.array(inner, { maxLength: 4 }).map(listValue),
    fc.array(fc.tuple(fc.stringMatching(/^k[a-z0-9]{0,5}$/), inner), { maxLength: 4 }).map(dictOf)
  );
};

describe('charter S2-6: memory accepts JSON values', () => {
  it.each([
    ['None', NONE],
    ['True', boolValue(true)],
    ['an int', intValue(-12)],
    ['a finite float', floatValue(1.5)],
    ['a string', strValue('text')],
    ['a list of mixed JSON', listValue([intValue(1), strValue('a'), NONE])],
    ['a dict with str keys', dictOf([['k', listValue([])]])],
  ])('stores %s', (_name, value) => {
    expect(bytesOf(value)).toBeGreaterThan(0);
  });
});

describe('charter S2-6: memory refuses every other kind at the store, with MemoryTypeError', () => {
  it.each([
    ['a tuple', tupleValue([intValue(1), intValue(2)])],
    ['a range', rangeValue(0, 3, 1)],
    ['a dict view', viewValue('keys', new Map([['a', NONE]]))],
    ['a one-time iterator', iteratorValue('enumerate', [])],
    ['a builtin function', { type: 'builtin', name: 'len' } as const],
    ['the math module', { type: 'module', name: 'math' } as const],
    ['a tuple nested inside a list', listValue([listValue([tupleValue([])])])],
    ['a dict with an int key', dictValue(new Map<number, Value>([[1, NONE]]))],
  ])('refuses %s', (_name, value) => {
    expect(faultOf(value).kind).toBe('MemoryTypeError');
  });

  it('refuses NaN and says so, because JSON has no NaN', () => {
    expect(faultOf(floatValue(Number.NaN))).toMatchObject({ kind: 'MemoryTypeError' });
    expect(faultOf(floatValue(Number.NaN)).message).toContain('nan');
  });

  it('refuses an infinity, because JSON has no infinity', () => {
    expect(faultOf(floatValue(Number.POSITIVE_INFINITY)).kind).toBe('MemoryTypeError');
  });

  it('reports the fault at the span it was given, so the line is the store', () => {
    expect(faultOf(tupleValue([]))).toMatchObject({ span });
  });
});

describe('charter S2-6: the serialised size is measured in bytes, as JSON text', () => {
  it.each([
    ['None', NONE, 4],
    ['True', boolValue(true), 4],
    ['False', boolValue(false), 5],
    ['0', intValue(0), 1],
    ['-12', intValue(-12), 3],
    ['1.5, as CPython writes it', floatValue(1.5), formatFloat(1.5).length],
    ['"a"', strValue('a'), 3],
    ['"é", two bytes in UTF-8', strValue('é'), 4],
    ['an empty list', listValue([]), 2],
    ['[1,2]', listValue([intValue(1), intValue(2)]), 5],
    ['an empty dict', dictOf([]), 2],
    ['{"k":1}', dictOf([['k', intValue(1)]]), 7],
  ])('counts %s as %i bytes', (_name, value, expected) => {
    expect(bytesOf(value)).toBe(expected);
  });

  it('accepts a dict of exactly 64 KB and refuses one byte more', () => {
    const exactly = (text: number) => dictOf([['k', strValue('x'.repeat(text))]]);
    expect(bytesOf(exactly(cap - 8), cap)).toBe(cap);
    expect(faultOf(exactly(cap - 7))).toMatchObject({ kind: 'MemoryLimit' });
  });
});

describe('charter S2-6: the measure is bounded, so shared structure cannot freeze the page', () => {
  it('faults with MemoryLimit at once for a list that shares one 10,000-item list 10,000 times', () => {
    const inner = listValue(Array.from({ length: 10_000 }, () => intValue(0)));
    const outer = listValue(Array.from({ length: 10_000 }, () => inner));
    expect(faultOf(outer)).toMatchObject({ kind: 'MemoryLimit' });
  });

  it('still reports a MemoryTypeError when the bad value sits inside a shared structure within the cap', () => {
    const bad = tupleValue([]);
    expect(faultOf(listValue([intValue(1), listValue([bad])]))).toMatchObject({
      kind: 'MemoryTypeError',
    });
  });
});

describe('charter S2-6: the measure equals the JSON text of the value, for every JSON value', () => {
  it('matches the UTF-8 length of JSON.stringify for random JSON values', () => {
    fc.assert(
      fc.property(jsonValue(3), (value) => {
        const text = JSON.stringify(plainOf(value));
        const exact = new TextEncoder().encode(text).length;
        expect(bytesOf(value, exact)).toBe(exact);
      }),
      { numRuns: 300 }
    );
  });

  it('refuses a random JSON value whose text is one byte more than the budget, with MemoryLimit', () => {
    fc.assert(
      fc.property(jsonValue(3), (value) => {
        const exact = new TextEncoder().encode(JSON.stringify(plainOf(value))).length;
        expect(measureMemory(value, span, exact - 1)).toMatchObject({ ok: false });
      }),
      { numRuns: 200 }
    );
  });
});
