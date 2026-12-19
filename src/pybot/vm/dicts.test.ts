import { describe, expect, it } from 'vitest';
import { evalPlain, runPlain } from '../../../tests/pybot/support/plain';
import { faultOf, raisedBy } from '../../../tests/pybot/support/runAssert';

/**
 * Charter S2-3 dicts and views (L1, LANGUAGE.md sections 3 and 5, PB-050, PB-136).
 * Behaviours: a dict keeps insertion order and an overwritten key keeps its place; get, keys, values, items, pop,
 * setdefault and update match CPython; keys(), values() and items() are views that iterate, have len and `in`, compare
 * as sets (keys, items) and cannot be indexed; `dict()` builds from pairs or another dict; dicts compare without regard
 * to order.
 * Non-behaviours: a key that is not a str or int (float, bool, None, tuple) is refused where Python would accept it
 * (PB-136); an unhashable key is TypeError as in Python.
 * Hostile: a key that is True or 1.0, popping from an empty dict with an unhashable key, bad pairs in update.
 * Oracle: CPython 3.12, pinned in the golden corpus.
 */

function inMain(...lines: readonly string[]): string {
  return `def main():\n${lines.map((line) => `    ${line}`).join('\n')}\n`;
}

const PAIRS = '{"b": 1, "a": 2, 3: "three"}';

describe('lookup and order (charter: insertion order)', () => {
  it.each([
    [`${PAIRS}["b"]`, 1],
    [`${PAIRS}[3]`, 'three'],
    [`${PAIRS}.get("a")`, 2],
    [`${PAIRS}.get("zz")`, null],
    [`${PAIRS}.get("zz", "d")`, 'd'],
    [`list(${PAIRS})`, ['b', 'a', 3]],
    [
      '{"k": 1, "j": 2, "k": 3}',
      {
        dict: [
          ['k', 3],
          ['j', 2],
        ],
      },
    ],
    ['{1: "x", 1: "y"}', { dict: [[1, 'y']] }],
    ['dict()', { dict: [] }],
    ['dict([("a", 1), ("a", 2)])', { dict: [['a', 2]] }],
    [
      'dict(["ab", "cd"])',
      {
        dict: [
          ['a', 'b'],
          ['c', 'd'],
        ],
      },
    ],
    ['dict({"x": 1})', { dict: [['x', 1]] }],
    ['dict({"a": 1}.items())', { dict: [['a', 1]] }],
  ])('gives %s', (expression, expected) => {
    expect(evalPlain(expression)).toEqual(expected);
  });

  it('keeps the place of an overwritten key and moves a re-added key to the end', () => {
    const source = inMain(
      'd = {"a": 1, "b": 2}',
      'd["a"] = 9',
      'd.pop("b")',
      'd["b"] = 3',
      'return list(d.items())'
    );
    expect(runPlain(source)).toEqual([{ tuple: ['a', 9] }, { tuple: ['b', 3] }]);
  });

  it('faults on a missing key with the key as the message, and on a key Python cannot hash', () => {
    expect(faultOf('{}["a"]')).toMatchObject({ kind: 'KeyError', message: "'a'" });
    expect(faultOf('{1: 2}[3]')).toMatchObject({ kind: 'KeyError', message: '3' });
    expect(faultOf('{}[[1]]')).toMatchObject({
      kind: 'TypeError',
      message: "unhashable type: 'list'",
    });
    expect(faultOf('{}.get({})').kind).toBe('TypeError');
  });
});

describe('dict methods (charter: get pop setdefault update)', () => {
  it.each([
    ['d.pop("a")', 1, { dict: [['b', 2]] }],
    [
      'd.pop("zz", "none")',
      'none',
      {
        dict: [
          ['a', 1],
          ['b', 2],
        ],
      },
    ],
    [
      'd.setdefault("a", 9)',
      1,
      {
        dict: [
          ['a', 1],
          ['b', 2],
        ],
      },
    ],
    [
      'd.setdefault("c", 9)',
      9,
      {
        dict: [
          ['a', 1],
          ['b', 2],
          ['c', 9],
        ],
      },
    ],
    [
      'd.setdefault("c")',
      null,
      {
        dict: [
          ['a', 1],
          ['b', 2],
          ['c', null],
        ],
      },
    ],
    [
      'd.update({"b": 5, "z": 0})',
      null,
      {
        dict: [
          ['a', 1],
          ['b', 5],
          ['z', 0],
        ],
      },
    ],
    [
      'd.update([("x", 1), ["a", 7]])',
      null,
      {
        dict: [
          ['a', 7],
          ['b', 2],
          ['x', 1],
        ],
      },
    ],
    [
      'd.update()',
      null,
      {
        dict: [
          ['a', 1],
          ['b', 2],
        ],
      },
    ],
  ])('%s returns %j and leaves %j', (call, result, after) => {
    expect(runPlain(inMain('d = {"a": 1, "b": 2}', `r = ${call}`, 'return [r, d]'))).toEqual([
      result,
      after,
    ]);
  });

  it.each([
    ['d = {"a": 1}', 'd.pop("b")', 'KeyError', "'b'"],
    ['d = {1: 1}', 'd.pop(2)', 'KeyError', '2'],
    ['d = {}', 'd.pop([1])', 'KeyError', '[1]'],
    ['d = {"a": 1}', 'd.pop([1])', 'TypeError', "unhashable type: 'list'"],
    [
      'd = {}',
      'd.update([(1, 2, 3)])',
      'ValueError',
      'dictionary update sequence element #0 has length 3; 2 is required',
    ],
    [
      'd = {}',
      'd.update([1])',
      'TypeError',
      'cannot convert dictionary update sequence element #0 to a sequence',
    ],
    ['d = {}', 'd.update(5)', 'TypeError', "'int' object is not iterable"],
    ['d = {}', 'd.get()', 'TypeError', 'dict.get expected at least 1 argument, got 0'],
  ])('%s then %s faults with %s', (setup, call, kind, message) => {
    expect(raisedBy(inMain(setup, call, 'return d'))).toMatchObject({ kind, message });
  });

  it('counts, groups and indexes with item assignment and augmented assignment', () => {
    const source = inMain(
      'counts = {}',
      'for word in ["a", "b", "a"]:',
      '    if word in counts:',
      '        counts[word] += 1',
      '    else:',
      '        counts[word] = 1',
      'return counts'
    );
    expect(runPlain(source)).toEqual({
      dict: [
        ['a', 2],
        ['b', 1],
      ],
    });
  });

  it('changes a list stored in a dict through the dict item', () => {
    const source = inMain('d = {"k": [1]}', 'd["k"].append(2)', 'd["k"] += [3]', 'return d');
    expect(runPlain(source)).toEqual({ dict: [['k', [1, 2, 3]]] });
  });
});

describe('views (charter: views)', () => {
  it.each([
    [`list(${PAIRS}.keys())`, ['b', 'a', 3]],
    [`list(${PAIRS}.values())`, [1, 2, 'three']],
    ['list({"a": 1}.items())', [{ tuple: ['a', 1] }]],
    ['len({"a": 1, "b": 2}.keys())', 2],
    ['"a" in {"a": 1}.keys()', true],
    ['1 in {"a": 1}.values()', true],
    ['("a", 1) in {"a": 1}.items()', true],
    ['("a", 2) in {"a": 1}.items()', false],
    ['("a",) in {"a": 1}.items()', false],
    ['{"a": 1, "b": 2}.keys() == {"b": 0, "a": 0}.keys()', true],
    ['{"a": 1}.items() == {"a": 1}.items()', true],
    ['{"a": 1}.items() == {"a": 2}.items()', false],
    ['{}.keys() == {}.items()', true],
    ['{"a": 1}.keys() == {"a": 1}.items()', false],
    ['{"a": 1}.values() == {"a": 1}.values()', false],
    ['bool({}.keys())', false],
    ['bool({"a": 1}.values())', true],
    ['tuple({"a": 1}.items())', { tuple: [{ tuple: ['a', 1] }] }],
  ])('gives %s', (expression, expected) => {
    expect(evalPlain(expression)).toEqual(expected);
  });

  it('iterates items with unpacking, keys by default and values on request', () => {
    const source = inMain(
      'out = []',
      'for key, value in {"a": 1, "b": 2}.items():',
      '    out.append(key + str(value))',
      'for key in {"c": 3}:',
      '    out.append(key)',
      'for value in {"d": 4}.values():',
      '    out.append(value)',
      'return out'
    );
    expect(runPlain(source)).toEqual(['a1', 'b2', 'c', 4]);
  });

  it('refuses indexing a view and calling a method a view does not have', () => {
    expect(faultOf('{"a": 1}.keys()[0]')).toMatchObject({
      kind: 'TypeError',
      message: "'dict_keys' object is not subscriptable",
    });
    expect(faultOf('{"a": 1}.keys().isdisjoint([1])').kind).toBe('NotYetSupported');
    expect(faultOf('{"a": 1}.keys().nothing()').kind).toBe('AttributeError');
  });
});

describe('equality and truth (charter: dict equality)', () => {
  it.each([
    ['{"a": 1, "b": 2} == {"b": 2, "a": 1}', true],
    ['{"a": 1} == {"a": 2}', false],
    ['{"a": 1} == {"a": 1, "b": 2}', false],
    ['{1: "x"} == {"1": "x"}', false],
    ['{"a": [1]} == {"a": [1]}', true],
    ['{"a": 1} == ["a"]', false],
    ['{} == {}', true],
    ['{"a": 1} != {"a": 1}', false],
    ['bool({})', false],
    ['not {"a": 1}', false],
  ])('gives %s = %j', (expression, expected) => {
    expect(evalPlain(expression)).toEqual(expected);
  });

  it('cannot order two dicts', () => {
    expect(faultOf('{"a": 1} < {"a": 2}')).toMatchObject({
      kind: 'TypeError',
      message: "'<' not supported between instances of 'dict' and 'dict'",
    });
  });
});

describe('keys PyBot refuses (charter: non-behaviours, PB-136)', () => {
  it.each([
    ['d[1.0]', 'float'],
    ['d[True]', 'bool'],
    ['d[None]', 'NoneType'],
    ['d[(1, 2)]', 'tuple'],
  ])('refuses %s because Python would match it to another key', (read, name) => {
    expect(raisedBy(inMain('d = {1: "one"}', `return ${read}`))).toMatchObject({
      kind: 'NotYetSupported',
      message: `PyBot dictionary keys must be str or int, not '${name}'`,
    });
  });

  it('refuses a refused key on every route into a dict', () => {
    expect(raisedBy(inMain('d = {}', 'd[1.5] = 1', 'return d')).kind).toBe('NotYetSupported');
    expect(raisedBy(inMain('return dict([(1.5, 1)])')).kind).toBe('NotYetSupported');
    expect(raisedBy(inMain('d = {}', 'd.setdefault(True)', 'return d')).kind).toBe(
      'NotYetSupported'
    );
    expect(faultOf('1.5 in {1: 1}').kind).toBe('NotYetSupported');
    expect(raisedBy(inMain('k = 1.5', 'return {k: 1}')).kind).toBe('NotYetSupported');
  });
});
