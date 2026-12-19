import { describe, expect, it } from 'vitest';
import { evalPlain, runPlain } from '../../../tests/pybot/support/plain';
import { faultOf, raisedBy } from '../../../tests/pybot/support/runAssert';

/**
 * Charter S2-3 limits (L5 adversarial, LANGUAGE.md section 8, PB-127):
 * Behaviours: a string past 64 KB or a list past 10,000 items faults with MemoryLimit, and a repeat that would pass
 * the cap faults before it allocates; copying a collection for an update is charged to a 200,000-element budget, so
 * a script that rewrites a big list over and over stops with AllocationLimit; builtins and methods cost one
 * instruction more per 8 items they read, and a sort one per item; collections nested deeper than 64 are refused by
 * the operations that must recurse, so no device's stack decides a result.
 * Hostile: the exact cap and one past it, a repeat of 10**9, a doubled string, 25 rewrites of a 10,000 item list,
 * a hostile nest of 70 lists, equal nests that are separate objects.
 * Oracle: PYBOT_LIMITS, read directly; CPython for the values inside the limits.
 */

function inMain(...lines: readonly string[]): string {
  return `def main():\n${lines.map((line) => `    ${line}`).join('\n')}\n`;
}

describe('size caps (charter: MemoryLimit)', () => {
  it('allows a string and a list exactly at the cap', () => {
    expect(evalPlain('len("x" * 65536)')).toBe(65536);
    expect(evalPlain('len([0] * 10000)')).toBe(10000);
  });

  it.each([
    ['"x" * 65537', 'the repeated sequence would be larger than PyBot allows'],
    ['[0] * 10001', 'the repeated sequence would be larger than PyBot allows'],
    ['(0,) * 1000000000', 'the repeated sequence would be larger than PyBot allows'],
    ['"abc" * 1000000000', 'the repeated sequence would be larger than PyBot allows'],
  ])('refuses %s', (expression, message) => {
    expect(faultOf(expression)).toMatchObject({ kind: 'MemoryLimit', message });
  });

  it('refuses growing past the cap by concatenation, doubling and append', () => {
    expect(raisedBy(inMain('s = "x" * 40000', 'return s + s')).kind).toBe('MemoryLimit');
    expect(raisedBy(inMain('s = "x" * 40000', 's += s', 'return s')).kind).toBe('MemoryLimit');
    expect(raisedBy(inMain('xs = [0] * 10000', 'xs.append(1)', 'return xs')).kind).toBe(
      'MemoryLimit'
    );
    expect(raisedBy(inMain('xs = [0] * 10000', 'xs += [1]', 'return xs')).kind).toBe('MemoryLimit');
    expect(raisedBy(inMain('xs = [0] * 10000', 'xs.insert(0, 1)', 'return xs')).kind).toBe(
      'MemoryLimit'
    );
    expect(raisedBy(inMain('xs = [0] * 6000', 'return list(xs + xs)')).kind).toBe('MemoryLimit');
  });

  it('refuses a string built by join or replace that passes the cap', () => {
    expect(raisedBy(inMain('return "".join(["x" * 40000, "y" * 40000])')).kind).toBe('MemoryLimit');
    expect(raisedBy(inMain('return ("ab" * 20000).replace("a", "xxxx")')).kind).toBe('MemoryLimit');
  });

  it('allows a repeat of an empty sequence however large the count', () => {
    expect(evalPlain('len("" * 1000000000)')).toBe(0);
    expect(evalPlain('len([] * 1000000000)')).toBe(0);
  });
});

describe('copy budget (charter: copiedElements, PB-127)', () => {
  it('lets a script rewrite a big list a few times', () => {
    const source = inMain(
      'xs = [0] * 10000',
      'for i in [1, 2, 3, 4, 5]:',
      '    xs[0] = i',
      'return xs[0]'
    );
    expect(runPlain(source)).toBe(5);
  });

  it('stops a script that rewrites a 10,000 item list 25 times', () => {
    const source = inMain(
      'xs = [0] * 10000',
      'for i in [1] * 25:',
      '    xs[0] = i',
      'return xs[0]'
    );
    expect(raisedBy(source)).toMatchObject({ kind: 'AllocationLimit' });
    expect(raisedBy(source).message).toContain('200000');
  });

  it('lets the instruction charge stop method rewrites of a big list before the copy budget does', () => {
    const source = inMain('xs = [0] * 10000', 'for i in [1] * 25:', '    xs.reverse()', 'return 0');
    expect(raisedBy(source).kind).toBe('BudgetExceeded');
  });

  it('keeps small updates far from the budget', () => {
    const source = inMain('xs = []', 'for i in [1] * 300:', '    xs.append(i)', 'return len(xs)');
    expect(runPlain(source)).toBe(300);
  });
});

describe('work charge (charter: instructions per item)', () => {
  it('costs a sort one instruction per item, so sorting 10,000 items exhausts the budget', () => {
    expect(raisedBy(inMain('xs = [0] * 10000', 'xs.sort()', 'return xs')).kind).toBe(
      'BudgetExceeded'
    );
    expect(runPlain(inMain('xs = [0] * 5000', 'xs.sort()', 'return len(xs)'))).toBe(5000);
  });

  it('costs a scan one instruction per 8 items', () => {
    const source = inMain(
      'xs = [0] * 800',
      'n = 0',
      'for i in [0] * 100:',
      '    n += xs.count(0)',
      'return n'
    );
    expect(raisedBy(source).kind).toBe('BudgetExceeded');
  });
});

describe('nesting limit (charter: no device decides a result)', () => {
  const nest = (depth: number): string =>
    `x = []\nfor i in [0] * ${depth}:\n    x = [x]\n`
      .split('\n')
      .map((line) => `    ${line}`)
      .join('\n');

  it('prints and compares a nest within the limit', () => {
    const source = `def main():\n${nest(60)}\n    y = []\n    for i in [0] * 60:\n        y = [y]\n    return [x == y, len(str(x))]\n`;
    expect(runPlain(source)).toEqual([true, 122]);
  });

  it('refuses to print, compare, order or sort a nest past the limit', () => {
    const base = `def main():\n${nest(70)}\n    y = []\n    for i in [0] * 70:\n        y = [y]\n`;
    expect(raisedBy(`${base}    return str(x)\n`).kind).toBe('NotYetSupported');
    expect(raisedBy(`${base}    return x == y\n`).kind).toBe('NotYetSupported');
    expect(raisedBy(`${base}    return x < y\n`).kind).toBe('NotYetSupported');
    expect(raisedBy(`${base}    z = [x, y]\n    z.sort()\n    return z\n`).kind).toBe(
      'NotYetSupported'
    );
  });
});
