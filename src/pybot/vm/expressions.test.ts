import { describe, expect, it } from 'vitest';
import { runAccepted } from '../../../tests/pybot/support/runAssert';
import { boolValue, floatValue, intValue, listValue, NONE, strValue, tupleValue } from './values';

/**
 * Charter (LANGUAGE.md sections 3 and 4): an expression evaluates to one value with the int and float tags kept;
 * `and` and `or` return the operand that decided them; a chained comparison evaluates each middle operand once and
 * stops at the first false link; lists and tuples keep their item order and kind; a name read is a global unless the
 * def binds it.
 * Hostile: a right-hand side that would raise, when the left side already decides the answer.
 * Oracle: CPython 3.12 results, written out for each program.
 */

function returns(expression: string, helpers = ''): ReturnType<typeof runAccepted> {
  return runAccepted(`${helpers}def main():\n    return ${expression}\n`);
}

function valueOf(expression: string, helpers = ''): unknown {
  const outcome = returns(expression, helpers);
  expect(outcome.status, outcome.status === 'raised' ? outcome.error.message : '').toBe('returned');
  return outcome.status === 'returned' ? outcome.value : undefined;
}

describe('arithmetic keeps the int and float tags', () => {
  it('keeps integer arithmetic an int and gives operator precedence', () => {
    expect(valueOf('1 + 2 * 3')).toEqual(intValue(7));
    expect(valueOf('(10 - 4) * 2')).toEqual(intValue(12));
  });

  it('makes true division a float, so 4 / 2 is 2.0', () => {
    expect(valueOf('4 / 2')).toEqual(floatValue(2));
  });

  it('negates with unary minus and keeps zero an int', () => {
    expect(valueOf('-(3)')).toEqual(intValue(-3));
    expect(valueOf('-0')).toEqual(intValue(0));
  });
});

describe('boolean operators return the operand that decided them', () => {
  it('returns the first truthy operand for or, or the last one', () => {
    expect(valueOf('0 or 5')).toEqual(intValue(5));
    expect(valueOf('0 or ""')).toEqual(strValue(''));
  });

  it('returns the first falsy operand for and, or the last one', () => {
    expect(valueOf('3 and 0')).toEqual(intValue(0));
    expect(valueOf('3 and 4')).toEqual(intValue(4));
  });

  it('does not evaluate the right side when the left side decides the answer', () => {
    const helpers = 'def boom():\n    return 1 / 0\n';
    expect(valueOf('None and boom()', helpers)).toEqual(NONE);
    expect(valueOf('1 or boom()', helpers)).toEqual(intValue(1));
  });
});

describe('comparisons', () => {
  it('returns a bool for each comparison operator', () => {
    expect(valueOf('1 < 2')).toEqual(boolValue(true));
    expect(valueOf('2 <= 1')).toEqual(boolValue(false));
    expect(valueOf('1 != 1.0')).toEqual(boolValue(false));
  });

  it('chains 0 < x < 10 and is True only when both links hold', () => {
    const helpers = 'LOW = 0\nHIGH = 10\n';
    expect(valueOf('LOW < 5 < HIGH', helpers)).toEqual(boolValue(true));
    expect(valueOf('LOW < 12 < HIGH', helpers)).toEqual(boolValue(false));
  });

  it('stops a chain at its first false link, so the later operands are never evaluated', () => {
    const helpers = 'def boom():\n    return 1 / 0\n';
    expect(valueOf('1 > 2 < boom()', helpers)).toEqual(boolValue(false));
  });

  it('answers is None and is not None', () => {
    expect(valueOf('None is None')).toEqual(boolValue(true));
    expect(valueOf('1 is not None')).toEqual(boolValue(true));
  });
});

describe('lists and tuples', () => {
  it('keeps the item order and the kind of a list and a tuple', () => {
    expect(valueOf('[1, (2, 3)]')).toEqual(
      listValue([intValue(1), tupleValue([intValue(2), intValue(3)])])
    );
  });

  it('reads a global constant from inside a def', () => {
    expect(valueOf('LIMIT', 'LIMIT = 5\n')).toEqual(intValue(5));
  });
});
