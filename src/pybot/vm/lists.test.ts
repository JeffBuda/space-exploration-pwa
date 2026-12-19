import { describe, expect, it } from 'vitest';
import { evalPlain, runPlain } from '../../../tests/pybot/support/plain';
import { faultOf, raisedBy } from '../../../tests/pybot/support/runAssert';

/**
 * Charter S2-3 lists and tuples (L1, LANGUAGE.md sections 3 and 5, PB-046, PB-050, PB-125).
 * Behaviours: indexing counts from either end; every list method (append extend pop insert remove index count sort
 * reverse) matches CPython, including the clamping of insert, the window of index and the stable sort order; an update
 * builds a new list and rebinds the name, so the old value is untouched; `+`, `*`, `+=` and `*=` follow Python; a
 * tuple is a real type distinct from a list.
 * Non-behaviours: a list reached through a call result (`d.get(k).append(1)`) is refused, because Python would share it.
 * Hostile: negative and boolean indexes, an index past the end, pop from empty, nan in a list, mixed types in a sort,
 * an update to a module-level list from inside a def, an update through a non-name root.
 * Oracle: CPython 3.12, pinned in the golden corpus.
 */

function inMain(...lines: readonly string[]): string {
  return `def main():\n${lines.map((line) => `    ${line}`).join('\n')}\n`;
}

describe('indexing and item assignment (charter: indexing, assignment)', () => {
  it.each([
    ['[10, 20, 30][-3]', 10],
    ['[10, 20, 30][True]', 20],
    ['(1, 2)[-1]', 2],
    ['[[1, 2], [3, 4]][1][-1]', 4],
    ['{"a": [1, [2, 3]]}["a"][1][0]', 2],
  ])('reads %s = %j', (expression, expected) => {
    expect(evalPlain(expression)).toEqual(expected);
  });

  it.each([
    ['[1][1]', 'IndexError', 'list index out of range'],
    ['[1][-2]', 'IndexError', 'list index out of range'],
    ['(1,)[1]', 'IndexError', 'tuple index out of range'],
    ['[1][1.0]', 'TypeError', 'list indices must be integers or slices, not float'],
    ['[1]["a"]', 'TypeError', 'list indices must be integers or slices, not str'],
    ['(1,)[None]', 'TypeError', 'tuple indices must be integers or slices, not NoneType'],
    ['5[0]', 'TypeError', "'int' object is not subscriptable"],
  ])('faults on %s', (expression, kind, message) => {
    expect(faultOf(expression)).toMatchObject({ kind, message });
  });

  it('stores into a list, a nested list and a dict of lists, each by rebuilding the path', () => {
    const source = inMain(
      'xs = [1, 2, 3]',
      'xs[0] = 10',
      'xs[-1] = 30',
      'grid = [[0, 0], [0, 0]]',
      'grid[1][0] = 5',
      'table = {"a": [1, 2]}',
      'table["a"][1] = 20',
      'table["b"] = [9]',
      'return [xs, grid, table]'
    );
    expect(runPlain(source)).toEqual([
      [10, 2, 30],
      [
        [0, 0],
        [5, 0],
      ],
      {
        dict: [
          ['a', [1, 20]],
          ['b', [9]],
        ],
      },
    ]);
  });

  it('swaps two items with a tuple assignment', () => {
    expect(runPlain(inMain('xs = [1, 2]', 'xs[0], xs[1] = xs[1], xs[0]', 'return xs'))).toEqual([
      2, 1,
    ]);
  });

  it('faults when assigning past the end, into a tuple or into a string', () => {
    expect(raisedBy(inMain('xs = [1]', 'xs[1] = 5', 'return xs'))).toMatchObject({
      kind: 'IndexError',
      message: 'list assignment index out of range',
    });
    expect(raisedBy(inMain('t = (1,)', 't[0] = 5', 'return t')).message).toBe(
      "'tuple' object does not support item assignment"
    );
    expect(raisedBy(inMain('s = "ab"', 's[0] = "x"', 'return s')).kind).toBe('TypeError');
  });
});

describe('list methods (charter: every method)', () => {
  it.each([
    ['xs.append(4)', [1, 2, 3, 4]],
    ['xs.extend([4, 5])', [1, 2, 3, 4, 5]],
    ['xs.extend((4,))', [1, 2, 3, 4]],
    ['xs.extend("ab")', [1, 2, 3, 'a', 'b']],
    ['xs.extend({"k": 1})', [1, 2, 3, 'k']],
    ['xs.insert(0, 9)', [9, 1, 2, 3]],
    ['xs.insert(-1, 9)', [1, 2, 9, 3]],
    ['xs.insert(100, 9)', [1, 2, 3, 9]],
    ['xs.insert(-100, 9)', [9, 1, 2, 3]],
    ['xs.remove(2)', [1, 3]],
    ['xs.reverse()', [3, 2, 1]],
    ['xs.pop()', [1, 2]],
    ['xs.pop(0)', [2, 3]],
    ['xs.pop(-2)', [1, 3]],
  ])('after %s the list is %j', (call, expected) => {
    expect(runPlain(inMain('xs = [1, 2, 3]', call, 'return xs'))).toEqual(expected);
  });

  it.each([
    ['xs.pop()', 1],
    ['xs.pop(0)', 1],
    ['xs.pop(1)', 2],
    ['xs.index(2)', 1],
    ['xs.index(1, 2)', 3],
    ['xs.index(1, -2, 5)', 3],
    ['xs.count(1)', 2],
    ['xs.count("z")', 0],
    ['xs.append(1)', null],
  ])('%s returns %j', (call, expected) => {
    expect(runPlain(inMain('xs = [1, 2, 3, 1]', `result = ${call}`, 'return result'))).toEqual(
      expected
    );
  });

  it('removes only the first match', () => {
    expect(runPlain(inMain('xs = [1, 2, 1]', 'xs.remove(1)', 'return xs'))).toEqual([2, 1]);
  });

  it('leaves the old list untouched because an update builds a new one (PB-125)', () => {
    const source = inMain('xs = [1]', 'before = xs + []', 'xs.append(2)', 'return [before, xs]');
    expect(runPlain(source)).toEqual([[1], [1, 2]]);
  });

  it.each([
    ['xs = []', 'xs.pop()', 'IndexError', 'pop from empty list'],
    ['xs = [1]', 'xs.pop(1)', 'IndexError', 'pop index out of range'],
    [
      'xs = [1]',
      'xs.pop(None)',
      'TypeError',
      "'NoneType' object cannot be interpreted as an integer",
    ],
    ['xs = [1]', 'xs.remove(2)', 'ValueError', '2 is not in list'],
    ['xs = [1]', 'xs.remove("a")', 'ValueError', "'a' is not in list"],
    ['xs = [1, 2]', 'xs.index(2, 0, 1)', 'ValueError', '2 is not in list'],
    [
      'xs = [1]',
      'xs.insert(0.5, 1)',
      'TypeError',
      "'float' object cannot be interpreted as an integer",
    ],
    ['xs = [1]', 'xs.extend(5)', 'TypeError', "'int' object is not iterable"],
    ['xs = [1]', 'xs.append()', 'TypeError', 'list.append() takes exactly one argument (0 given)'],
  ])('%s then %s faults with %s', (setup, call, kind, message) => {
    expect(raisedBy(inMain(setup, call, 'return xs'))).toMatchObject({ kind, message });
  });
});

describe('sort and reverse (charter: sort)', () => {
  it.each([
    ['[3, 1, 2]', [1, 2, 3]],
    ['[2, 1.5, True, 0, -1]', [-1, 0, true, { float: 1.5 }, 2]],
    ['["b", "B", "a", ""]', ['', 'B', 'a', 'b']],
    ['["😀", "\\uffff"]', ['￿', '😀']],
    [
      '[(2, "b"), (1, "z"), (2, "a")]',
      [{ tuple: [1, 'z'] }, { tuple: [2, 'a'] }, { tuple: [2, 'b'] }],
    ],
    ['[[2], [1, 5], [1]]', [[1], [1, 5], [2]]],
    ['[]', []],
  ])('sorts %s', (items, expected) => {
    expect(runPlain(inMain(`xs = ${items}`, 'xs.sort()', 'return xs'))).toEqual(expected);
  });

  it('keeps equal items in their original order, which only a stable sort does', () => {
    const source = inMain('xs = [1, 1.0, True, 1.0, 1]', 'xs.sort()', 'return xs');
    expect(runPlain(source)).toEqual([1, { float: 1 }, true, { float: 1 }, 1]);
  });

  it('faults on items Python cannot order, or when sort is given an argument', () => {
    expect(raisedBy(inMain('xs = [1, "a"]', 'xs.sort()', 'return xs')).kind).toBe('TypeError');
    expect(raisedBy(inMain('xs = [[1, "a"], [1, 2]]', 'xs.sort()', 'return xs')).kind).toBe(
      'TypeError'
    );
    expect(raisedBy(inMain('xs = [1]', 'xs.sort(1)', 'return xs')).kind).toBe('TypeError');
  });

  it('refuses to sort a list holding a nan, whose order depends on the algorithm', () => {
    const source = inMain('big = 1e308 * 10', 'xs = [1, big - big, 0]', 'xs.sort()', 'return xs');
    expect(raisedBy(source).kind).toBe('NotYetSupported');
  });
});

describe('sequence operators (charter: +, *, +=, *=, order, equality)', () => {
  it.each([
    ['[1] + [2]', [1, 2]],
    ['(1,) + (2,)', { tuple: [1, 2] }],
    ['[1, 2] * 2', [1, 2, 1, 2]],
    ['2 * (1,)', { tuple: [1, 1] }],
    ['[1] * 0', []],
    ['[1] * -3', []],
    ['[1] * True', [1]],
    ['[1, 2] == [1, 2]', true],
    ['[1, 2] == (1, 2)', false],
    ['[1] == [1.0]', true],
    ['[[1]] == [[1]]', true],
    ['[1, 2] < [1, 3]', true],
    ['[1, 2] < [1, 2, 0]', true],
    ['(1, 2) >= (1, 2)', true],
    ['[] < [0]', true],
    ['[1, "a"] < [2, 5]', true],
  ])('gives %s = %j', (expression, expected) => {
    expect(evalPlain(expression)).toEqual(expected);
  });

  it.each([
    ['xs += [2, 3]', [1, 2, 3]],
    ['xs += (2,)', [1, 2]],
    ['xs += "ab"', [1, 'a', 'b']],
    ['xs += {"k": 1}', [1, 'k']],
    ['xs *= 2', [1, 1]],
    ['xs *= 0', []],
  ])('after %s the list is %j', (statement, expected) => {
    expect(runPlain(inMain('xs = [1]', statement, 'return xs'))).toEqual(expected);
  });

  it('augments a tuple by building a new one and an item by combining it in place', () => {
    expect(runPlain(inMain('t = (1,)', 't += (2,)', 't *= 2', 'return t'))).toEqual({
      tuple: [1, 2, 1, 2],
    });
    expect(runPlain(inMain('xs = [1, 2]', 'xs[1] += 40', 'return xs'))).toEqual([1, 42]);
  });

  it.each([
    ['[1] + (2,)', 'can only concatenate list (not "tuple") to list'],
    ['(1,) + [2]', 'can only concatenate tuple (not "list") to tuple'],
    ['[1] + 1', 'can only concatenate list (not "int") to list'],
    ['[1] * 1.5', "can't multiply sequence by non-int of type 'float'"],
    ['1.5 * [1]', "can't multiply sequence by non-int of type 'float'"],
    ['[1] - [1]', "unsupported operand type(s) for -: 'list' and 'list'"],
    ['[1] < 2', "'<' not supported between instances of 'list' and 'int'"],
    ['[1, "a"] < [1, 2]', "'<' not supported between instances of 'str' and 'int'"],
  ])('faults on %s', (expression, message) => {
    expect(faultOf(expression)).toMatchObject({ kind: 'TypeError', message });
  });
});

describe('tuples and unpacking (charter: tuple type)', () => {
  it('builds tuples from any iterable and keeps them apart from lists', () => {
    expect(evalPlain('[tuple("ab"), tuple([1]), tuple(), list((1, 2)), list("ab")]')).toEqual([
      { tuple: ['a', 'b'] },
      { tuple: [1] },
      { tuple: [] },
      [1, 2],
      ['a', 'b'],
    ]);
  });

  it('unpacks any iterable of the right length, and faults otherwise', () => {
    expect(
      runPlain(
        inMain(
          'a, b = "hi"',
          'c, d = [1, 2]',
          'e, f = {"k": 1, "j": 2}',
          'return [a, b, c, d, e, f]'
        )
      )
    ).toEqual(['h', 'i', 1, 2, 'k', 'j']);
    expect(raisedBy(inMain('a, b = 5', 'return a')).message).toBe(
      'cannot unpack non-iterable int object'
    );
  });
});

describe('membership in sequences (charter: in)', () => {
  it.each([
    ['2 in [1, 2]', true],
    ['[1] in [[1], [2]]', true],
    ['1.0 in [1]', true],
    ['True in [1]', true],
    ['None in [None]', true],
    ['3 not in (1, 2)', true],
    ['"x" in ()', false],
  ])('gives %s = %j', (expression, expected) => {
    expect(evalPlain(expression)).toEqual(expected);
  });

  it('faults on a container that cannot be searched', () => {
    expect(faultOf('1 in 5')).toMatchObject({
      kind: 'TypeError',
      message: "argument of type 'int' is not iterable",
    });
  });
});

describe('where a list may be changed (charter: non-behaviours, hostile)', () => {
  it('refuses to change a collection that came from a call, which Python would share', () => {
    const source = inMain('d = {"k": [1]}', 'd.get("k").append(2)', 'return d');
    expect(raisedBy(source)).toMatchObject({
      kind: 'NotYetSupported',
      message: 'PyBot changes a list or dict only through a name',
    });
  });

  it('refuses to change a module-level list inside a def', () => {
    const source = 'ITEMS = [1]\n\ndef main():\n    ITEMS.append(2)\n    return ITEMS\n';
    expect(raisedBy(source).message).toBe(
      "PyBot cannot change the module-level collection 'ITEMS' inside a def"
    );
  });

  it('lets a def change its own local list and return it', () => {
    const source =
      'def build():\n    xs = []\n    xs.append(1)\n    return xs\n\ndef main():\n    return build()\n';
    expect(runPlain(source)).toEqual([1]);
  });

  it('faults on a method name that is not a method, and on a method held without a call', () => {
    expect(raisedBy(inMain('xs = [1]', 'xs.copy()', 'return xs')).kind).toBe('NotYetSupported');
    expect(raisedBy(inMain('xs = [1]', 'f = xs.append', 'return 0')).kind).toBe('NotYetSupported');
    expect(raisedBy(inMain('xs = [1]', 'xs.nothing', 'return 0')).kind).toBe('AttributeError');
  });
});
