import { describe, expect, it } from 'vitest';
import {
  assertAccepted,
  assertOnlyDiagnostic,
  assertRejected,
} from '../../../tests/pybot/support/checkAssert';
import { evalPlain, runPlain } from '../../../tests/pybot/support/plain';
import { raisedBy } from '../../../tests/pybot/support/runAssert';

describe('isinstance builtin', () => {
  it('checks all 7 built-in types and honors bool as a subclass of int', () => {
    expect(evalPlain('isinstance(42, int)')).toBe(true);
    expect(evalPlain('isinstance(3.5, float)')).toBe(true);
    expect(evalPlain('isinstance("Fe", str)')).toBe(true);
    expect(evalPlain('isinstance(True, bool)')).toBe(true);
    expect(evalPlain('isinstance(True, int)')).toBe(true);
    expect(evalPlain('isinstance(False, int)')).toBe(true);
    expect(evalPlain('isinstance(1, bool)')).toBe(false);
    expect(evalPlain('isinstance([1], list)')).toBe(true);
    expect(evalPlain('isinstance({"a": 1}, dict)')).toBe(true);
    expect(evalPlain('isinstance((1, 2), tuple)')).toBe(true);
    expect(evalPlain('isinstance(None, int)')).toBe(false);
    expect(evalPlain('isinstance(lambda x: x, int)')).toBe(false);
  });

  it('supports tuples and nested tuples of types', () => {
    expect(evalPlain('isinstance(3.5, (int, float))')).toBe(true);
    expect(evalPlain('isinstance("Fe", (int, (float, str)))')).toBe(true);
    expect(evalPlain('isinstance([1], (int, float, str))')).toBe(false);
    expect(evalPlain('isinstance(1, ())')).toBe(false);
  });

  it('raises TypeError for invalid classinfo or wrong arity', () => {
    expect(raisedBy('def main():\n    return isinstance(1, 2)\n')).toMatchObject({
      kind: 'TypeError',
      message: 'isinstance() arg 2 must be a type, a tuple of types, or a union',
    });
    expect(raisedBy('def main():\n    return isinstance(1, (int, "str"))\n')).toMatchObject({
      kind: 'TypeError',
    });
    expect(raisedBy('def main():\n    return isinstance(1)\n')).toMatchObject({
      kind: 'TypeError',
      message: 'isinstance expected 2 arguments, got 1',
    });
    expect(raisedBy('def main():\n    return isinstance(1, int, extra=1)\n')).toMatchObject({
      kind: 'TypeError',
      message: 'isinstance() takes no keyword arguments',
    });
  });
});

describe('keyword arguments and default parameter values (L1)', () => {
  it('supports default values evaluated at def time and keyword calls in any order', () => {
    const source = [
      'BASE = 10',
      'def compute(a, b=BASE, c=2):',
      '    return a * 100 + b * 10 + c',
      'def main():',
      '    return [compute(1), compute(1, 3), compute(1, c=5), compute(c=4, a=2, b=3)]',
    ].join('\n');
    expect(runPlain(source)).toEqual([202, 132, 205, 234]);
  });

  it('reports CPython TypeErrors for bad keyword and positional argument bindings', () => {
    const base = 'def f(a, b, c=0):\n    return a + b + c\n';
    expect(raisedBy(`${base}def main():\n    return f(1, 2, d=3)\n`)).toMatchObject({
      kind: 'TypeError',
      message: "f() got an unexpected keyword argument 'd'",
    });
    expect(raisedBy(`${base}def main():\n    return f(1, a=2, b=3)\n`)).toMatchObject({
      kind: 'TypeError',
      message: "f() got multiple values for argument 'a'",
    });
    expect(raisedBy(`${base}def main():\n    return f()\n`)).toMatchObject({
      kind: 'TypeError',
      message: "f() missing 2 required positional arguments: 'a' and 'b'",
    });
    expect(raisedBy(`${base}def main():\n    return f(1, 2, 3, 4)\n`)).toMatchObject({
      kind: 'TypeError',
      message: 'f() takes from 2 to 3 positional arguments but 4 were given',
    });
    const three = 'def g(a, b, c):\n    return a\n';
    expect(raisedBy(`${three}def main():\n    return g()\n`)).toMatchObject({
      kind: 'TypeError',
      message: "g() missing 3 required positional arguments: 'a', 'b', and 'c'",
    });
  });

  it('rejects positional-after-keyword, duplicate keywords, and non-default after default', () => {
    expect(
      assertOnlyDiagnostic('def f(a=1, b):\n    return a\ndef main():\n    return 1\n').code
    ).toBe('parameter.default_order');
    expect(
      assertOnlyDiagnostic('def f(a=1):\n    return a\ndef main():\n    return f(a=1, a=2)\n').code
    ).toBe('call.duplicate_keyword');
    expect(
      assertOnlyDiagnostic('def f(a, b):\n    return a\ndef main():\n    return f(a=1, 2)\n').code
    ).toBe('syntax');
  });

  it('supports key= and reverse= on sorted() and list.sort() while preserving stability', () => {
    const source = [
      'def main():',
      '    pairs = [("a", 2), ("b", 1), ("c", 2), ("d", 1)]',
      '    asc = sorted(pairs, key=lambda p: p[1])',
      '    desc = sorted(pairs, key=lambda p: p[1], reverse=True)',
      '    in_place = list(pairs)',
      '    in_place.sort(key=lambda p: p[1], reverse=True)',
      '    return [asc, desc, in_place]',
    ].join('\n');
    expect(runPlain(source)).toEqual([
      [{ tuple: ['b', 1] }, { tuple: ['d', 1] }, { tuple: ['a', 2] }, { tuple: ['c', 2] }],
      [{ tuple: ['a', 2] }, { tuple: ['c', 2] }, { tuple: ['b', 1] }, { tuple: ['d', 1] }],
      [{ tuple: ['a', 2] }, { tuple: ['c', 2] }, { tuple: ['b', 1] }, { tuple: ['d', 1] }],
    ]);
  });

  it('supports key= and default= on min() and max()', () => {
    const source = [
      'def main():',
      '    words = ["pear", "fig", "apple", "kiwi"]',
      '    shortest = min(words, key=len)',
      '    longest = max(words, key=len)',
      '    fallback = max([], default="none", key=len)',
      '    multi = min("zzz", "aa", "bb", key=len)',
      '    return [shortest, longest, fallback, multi]',
    ].join('\n');
    expect(runPlain(source)).toEqual(['fig', 'apple', 'none', 'aa']);
  });

  it('rejects bad keyword arguments on sorted, list.sort, min, max, and plain builtins', () => {
    expect(raisedBy('def main():\n    return sorted([1, 2], reverse="yes")\n')).toMatchObject({
      kind: 'TypeError',
    });
    expect(raisedBy('def main():\n    return sorted([1, 2], bad=1)\n')).toMatchObject({
      kind: 'TypeError',
      message: "sorted() got an unexpected keyword argument 'bad'",
    });
    expect(raisedBy('def main():\n    return min(1, 2, default=0)\n')).toMatchObject({
      kind: 'TypeError',
      message: 'Cannot specify a default for min() with multiple positional arguments',
    });
    expect(raisedBy('def main():\n    return len(obj=[1])\n')).toMatchObject({
      kind: 'TypeError',
      message: 'len() takes no keyword arguments',
    });
    expect(
      raisedBy('def main():\n    xs = [1]\n    xs.append(item=2)\n    return xs\n')
    ).toMatchObject({
      kind: 'TypeError',
      message: 'append() takes no keyword arguments',
    });
  });
});

describe('lambda expressions (L7)', () => {
  it('supports zero-arg, multi-arg, default-arg, keyword calls, and higher-order callbacks', () => {
    const source = [
      'def run_first(steps):',
      '    for step in steps:',
      '        result = step()',
      '        if result is not None:',
      '            return result',
      '    return None',
      'def main():',
      '    scale = lambda x, factor=2: x * factor',
      '    chosen = run_first([lambda: None, lambda: scale(5, factor=3), lambda: 99])',
      '    return [scale(4), chosen]',
    ].join('\n');
    expect(runPlain(source)).toEqual([8, 15]);
  });

  it('captures read-only enclosing parameters, locals, if/else bindings, and outer lambda params', () => {
    const source = [
      'def make_adder(base):',
      '    return lambda x: base + x',
      'def main():',
      '    flag = True',
      '    if flag:',
      '        bonus = 10',
      '    else:',
      '        bonus = 20',
      '    add_five = make_adder(5)',
      '    nested = (lambda a: lambda b: a + b + bonus)(3)',
      '    return [add_five(7), nested(4)]',
    ].join('\n');
    expect(runPlain(source)).toEqual([12, 17]);
  });

  it('refuses capturing variables that are reassigned, forward-referenced, or loop-bound', () => {
    expect(
      assertOnlyDiagnostic('def main():\n    x = 1\n    f = lambda: x\n    x = 2\n    return f()\n')
        .code
    ).toBe('lambda.capture_reassigned');
    expect(
      assertOnlyDiagnostic('def main():\n    f = lambda: x\n    x = 1\n    return f()\n').code
    ).toBe('lambda.capture_reassigned');
    expect(
      assertOnlyDiagnostic(
        'def main():\n    fns = []\n    for x in [1, 2]:\n        fns.append(lambda: x)\n    return fns[0]()\n'
      ).code
    ).toBe('lambda.capture_reassigned');
    expect(
      assertOnlyDiagnostic(
        'def main():\n    fns = [lambda: x for x in [1, 2]]\n    return fns[0]()\n'
      ).code
    ).toBe('lambda.capture_reassigned');
  });

  it('enforces alias safety when a lambda captures a list that is mutated later', () => {
    expect(
      assertRejected(
        'def main():\n    xs = [1]\n    f = lambda: xs\n    xs.append(2)\n    return f()\n'
      ).map((d) => d.code)
    ).toContain('alias.escapes');
  });
});

describe('list comprehensions (L3)', () => {
  it('supports mapping, multiple filters, multiple for clauses, tuple unpacking, and one-time iterators', () => {
    const source = [
      'def main():',
      '    squares = [x * x for x in range(1, 5)]',
      '    evens = [x for x in range(10) if x > 2 if x % 2 == 0]',
      '    pairs = [(a, b) for a in [1, 2] for b in [10, 20] if a + b > 11]',
      '    d = {"Fe": 5, "Cu": 0, "Au": 3}',
      '    held = [k for k, v in d.items() if v > 0]',
      '    indexed = [i * 10 + v for i, v in enumerate([3, 4])]',
      '    zipped = [a + b for a, b in zip([1, 2], [10, 20])]',
      '    rev = [x for x in reversed([1, 2, 3])]',
      '    return [squares, evens, pairs, held, indexed, zipped, rev]',
    ].join('\n');
    expect(runPlain(source)).toEqual([
      [1, 4, 9, 16],
      [4, 6, 8],
      [{ tuple: [1, 20] }, { tuple: [2, 10] }, { tuple: [2, 20] }],
      ['Fe', 'Au'],
      [3, 14],
      [11, 22],
      [3, 2, 1],
    ]);
  });

  it('isolates comprehension loop variables from the enclosing scope and allows shadowing outer iter', () => {
    const source = [
      'def main():',
      '    x = [1, 2, 3]',
      '    doubled = [x * 2 for x in x]',
      '    nested = [[i * j for j in range(1, 4)] for i in range(1, 3)]',
      '    return [x, doubled, nested]',
    ].join('\n');
    expect(runPlain(source)).toEqual([
      [1, 2, 3],
      [2, 4, 6],
      [
        [1, 2, 3],
        [2, 4, 6],
      ],
    ]);
  });

  it('produces an owned list that can be mutated safely and enforces VM budgets lazily on huge ranges', () => {
    assertAccepted(
      'def main():\n    xs = [x for x in range(3)]\n    xs.append(9)\n    return xs\n'
    );
    expect(
      runPlain('def main():\n    xs = [x for x in range(3)]\n    xs.append(9)\n    return xs\n')
    ).toEqual([0, 1, 2, 9]);
    expect(raisedBy('def main():\n    return [x for x in range(1000000)]\n')).toMatchObject({
      kind: 'BudgetExceeded',
    });
  });

  it('rejects non-assignable comprehension targets and keeps dict/set/generator comprehensions refused', () => {
    expect(assertOnlyDiagnostic('def main():\n    return [x for 1 in [1]]\n').code).toBe('syntax');
    expect(assertOnlyDiagnostic('def main():\n    return [ship for ship in [1]]\n').code).toBe(
      'name.reserved'
    );
    expect(assertOnlyDiagnostic('def main():\n    return (x for x in [1])\n').code).toBe(
      'unsupported.comprehension'
    );
    expect(assertOnlyDiagnostic('def main():\n    return {x: x for x in [1]}\n').code).toBe(
      'unsupported.comprehension'
    );
  });

  it('handles edge cases: lambda equality, faults, keyed sort errors, random.shuffle kwargs, and comprehension faults', () => {
    expect(
      runPlain('def main():\n    f = lambda: 1\n    g = lambda: 1\n    return [f == f, f == g]\n')
    ).toEqual([true, false]);
    expect(raisedBy('def main():\n    f = lambda x: x\n    return f(1, 2)\n')).toMatchObject({
      kind: 'TypeError',
      message: '<lambda>() takes 1 positional argument but 2 were given',
    });
    expect(raisedBy('def main():\n    f = lambda: 1 // 0\n    return f()\n')).toMatchObject({
      kind: 'ZeroDivisionError',
    });
    expect(raisedBy('def main():\n    return sorted()\n')).toMatchObject({
      kind: 'TypeError',
    });
    expect(
      raisedBy('def main():\n    return sorted([1, 2], key=lambda x: 1 // 0)\n')
    ).toMatchObject({
      kind: 'ZeroDivisionError',
    });
    expect(raisedBy('def main():\n    return sorted([1, "a"], reverse=True)\n')).toMatchObject({
      kind: 'TypeError',
    });
    expect(raisedBy('def main():\n    xs = [1, 2]\n    xs.sort(1)\n    return xs\n')).toMatchObject(
      {
        kind: 'TypeError',
      }
    );
    expect(
      raisedBy('def main():\n    xs = [1, 2]\n    xs.sort(bad=1)\n    return xs\n')
    ).toMatchObject({
      kind: 'TypeError',
    });
    expect(
      raisedBy('def main():\n    xs = [1, 2]\n    xs.sort(key=lambda x: 1 // 0)\n    return xs\n')
    ).toMatchObject({
      kind: 'ZeroDivisionError',
    });
    expect(raisedBy('def main():\n    return min()\n')).toMatchObject({
      kind: 'TypeError',
    });
    expect(raisedBy('def main():\n    return min([], key=len)\n')).toMatchObject({
      kind: 'ValueError',
    });
    expect(raisedBy('def main():\n    return min([1, "a"])\n')).toMatchObject({
      kind: 'TypeError',
    });
    expect(
      raisedBy(
        'import random\ndef main():\n    xs = [1, 2]\n    random.shuffle(xs, bad=1)\n    return xs\n'
      )
    ).toMatchObject({
      kind: 'TypeError',
    });
    expect(raisedBy('def main():\n    return [x for x in 5]\n')).toMatchObject({
      kind: 'TypeError',
    });
    expect(raisedBy('def main():\n    return [1 // x for x in [1, 0]]\n')).toMatchObject({
      kind: 'ZeroDivisionError',
    });
    expect(raisedBy('def main():\n    return [x for x in [1] if 1 // 0]\n')).toMatchObject({
      kind: 'ZeroDivisionError',
    });
  });
});
