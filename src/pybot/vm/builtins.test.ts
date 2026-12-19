import { describe, expect, it } from 'vitest';
import { evaluates, faultOf, raisedBy, runAccepted } from '../../../tests/pybot/support/runAssert';
import { boolValue, intValue } from './values';

/**
 * Charter S2-2 (L1, LANGUAGE.md sections 4 and 5): a builtin is a value found after the locals and the module's own
 * names. Behaviours: a def or an assignment hides a builtin of the same name, as in Python; a name the def assigns is
 * local for the whole def, so reading the builtin first is UnboundLocalError; a builtin can be bound to a name, passed
 * to a def and called there; it is truthy, equal only to itself and has Python's type name in error messages; calling
 * the result of a builtin that is not callable is TypeError.
 * Hostile: a def named like a builtin, a read before a local assignment, a builtin in arithmetic.
 * Oracle: CPython 3.12 scoping rules and error text.
 */

describe('builtin lookup order', () => {
  it('lets a module-level def hide a builtin for the whole module', () => {
    const source = 'def round(x):\n    return 42\n\ndef main():\n    return round(2.5)\n';
    expect(runAccepted(source)).toEqual({ status: 'returned', value: intValue(42) });
  });

  it('lets a local assignment hide a builtin inside that def only', () => {
    const source =
      'def hidden():\n    int = 5\n    return int\n\ndef main():\n    return [hidden(), int("7")]\n';
    expect(runAccepted(source)).toEqual({
      status: 'returned',
      value: { type: 'list', items: [intValue(5), intValue(7)] },
    });
  });

  it('raises UnboundLocalError when a def reads a builtin name it assigns later', () => {
    const source = 'def main():\n    first = int\n    int = 3\n    return first\n';
    expect(raisedBy(source)).toMatchObject({ kind: 'UnboundLocalError', line: 2 });
  });
});

describe('a builtin is a first-class value', () => {
  it('can be bound to a name and called', () => {
    const source = 'def main():\n    convert = round\n    return convert(2.5)\n';
    expect(runAccepted(source)).toEqual({ status: 'returned', value: intValue(2) });
  });

  it('can be passed to a def and called there', () => {
    const source = 'def apply(f, x):\n    return f(x)\n\ndef main():\n    return apply(int, 3.9)\n';
    expect(runAccepted(source)).toEqual({ status: 'returned', value: intValue(3) });
  });

  it('is truthy and equal only to itself', () => {
    expect(evaluates('bool(round)')).toEqual(boolValue(true));
    expect(evaluates('round == round')).toEqual(boolValue(true));
    expect(evaluates('round == int')).toEqual(boolValue(false));
    expect(evaluates('round != int')).toEqual(boolValue(true));
    expect(evaluates('round == 1')).toEqual(boolValue(false));
  });

  it('is named builtin_function_or_method in a TypeError, as in Python', () => {
    expect(faultOf('round + 1')).toMatchObject({
      kind: 'TypeError',
      message: "unsupported operand type(s) for +: 'builtin_function_or_method' and 'int'",
    });
  });

  it('raises TypeError when the value a builtin returned is called', () => {
    expect(faultOf('round(1.5)(2)')).toMatchObject({
      kind: 'TypeError',
      message: "'int' object is not callable",
    });
  });
});
