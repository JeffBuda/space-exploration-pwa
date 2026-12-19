import { describe, expect, it } from 'vitest';
import type { Span } from '../ast/nodes';
import { equalityOf } from './comparison';
import { binaryOperation, compareOperation, unaryOperation } from './operators';
import type { Outcome } from './outcome';
import type { PyError } from './errors';
import { boolValue, floatValue, intValue, listValue, NONE, strValue, tupleValue } from './values';

/**
 * Charter (LANGUAGE.md sections 3 and 8, PB-045): `+ - *` keep an int an int and any float operand makes a float;
 * `/` always gives a float; dividing by zero is ZeroDivisionError with CPython's text; an int result outside the
 * safe range is OverflowError; `str + str` concatenates; other mixes are TypeError with CPython's text; ordering is
 * NaN-safe; `1 == 1.0` and `True == 1`; `is` only compares with None; operators not yet in v1 are reported as not
 * yet supported, never answered.
 * Hostile: nan, the largest int, zero divisors, a list and a string in arithmetic.
 * Oracle: CPython 3.12 values and messages, written out by hand from the same semantics.
 */

const span: Span = { line: 1, col: 1, endLine: 1, endCol: 2 };

function value<T>(outcome: Outcome<T>): T {
  expect(outcome.ok, outcome.ok ? '' : outcome.error.message).toBe(true);
  if (!outcome.ok) {
    throw new Error('unreachable: the assertion above failed');
  }
  return outcome.value;
}

function error(outcome: Outcome<unknown>): PyError {
  expect(outcome.ok, 'expected a fault').toBe(false);
  if (outcome.ok) {
    throw new Error('unreachable: the assertion above failed');
  }
  return outcome.error;
}

describe('arithmetic on ints and floats', () => {
  it('keeps int plus int an int', () => {
    expect(value(binaryOperation('Add', intValue(2), intValue(3), span))).toEqual(intValue(5));
  });

  it('makes the result a float as soon as one operand is a float', () => {
    expect(value(binaryOperation('Add', intValue(1), floatValue(2), span))).toEqual(floatValue(3));
    expect(value(binaryOperation('Mult', floatValue(0.5), intValue(4), span))).toEqual(
      floatValue(2)
    );
  });

  it('gives a float for true division, so 4 / 2 is 2.0', () => {
    expect(value(binaryOperation('Div', intValue(4), intValue(2), span))).toEqual(floatValue(2));
  });

  it('counts a bool as its int, so True + True is the int 2', () => {
    expect(value(binaryOperation('Add', boolValue(true), boolValue(true), span))).toEqual(
      intValue(2)
    );
  });

  it('faults with OverflowError when an int result leaves the safe range', () => {
    const outcome = binaryOperation('Add', intValue(Number.MAX_SAFE_INTEGER), intValue(1), span);
    expect(error(outcome).kind).toBe('OverflowError');
  });

  it('keeps a negative int result that is still in range', () => {
    expect(value(binaryOperation('Sub', intValue(1), intValue(4), span))).toEqual(intValue(-3));
  });
});

describe('zero divisors', () => {
  it('raises ZeroDivisionError with CPython text for an int divisor of zero', () => {
    const fault = error(binaryOperation('Div', intValue(1), intValue(0), span));
    expect(fault).toMatchObject({ kind: 'ZeroDivisionError', message: 'division by zero' });
  });

  it('uses the float wording when either operand is a float', () => {
    const fault = error(binaryOperation('Div', intValue(1), floatValue(0), span));
    expect(fault).toMatchObject({ kind: 'ZeroDivisionError', message: 'float division by zero' });
  });
});

describe('strings and mixed types', () => {
  it('concatenates two strings', () => {
    expect(value(binaryOperation('Add', strValue('ab'), strValue('cd'), span))).toEqual(
      strValue('abcd')
    );
  });

  it('raises TypeError with CPython text when a string meets a number', () => {
    const fault = error(binaryOperation('Add', strValue('a'), intValue(1), span));
    expect(fault).toMatchObject({
      kind: 'TypeError',
      message: 'can only concatenate str (not "int") to str',
    });
  });

  it('raises TypeError with CPython text when a number meets a string', () => {
    const fault = error(binaryOperation('Add', intValue(1), strValue('a'), span));
    expect(fault.message).toBe("unsupported operand type(s) for +: 'int' and 'str'");
  });

  it('concatenates two lists into a new list', () => {
    const joined = value(
      binaryOperation('Add', listValue([intValue(1)]), listValue([intValue(2)]), span)
    );
    expect(joined).toEqual(listValue([intValue(1), intValue(2)]));
  });

  it('reports an operator not in v1 as not yet supported', () => {
    expect(error(binaryOperation('LShift', intValue(7), intValue(2), span)).kind).toBe(
      'NotYetSupported'
    );
  });
});

describe('unary operators', () => {
  it('negates an int without producing a negative zero', () => {
    const zero = value(unaryOperation('USub', intValue(0), span));
    expect(zero).toEqual(intValue(0));
    expect(zero.type === 'int' && Object.is(zero.value, 0)).toBe(true);
  });

  it('negates a float, keeping its tag', () => {
    expect(value(unaryOperation('USub', floatValue(2.5), span))).toEqual(floatValue(-2.5));
  });

  it('applies not to any value through truthiness', () => {
    expect(value(unaryOperation('Not', NONE, span))).toEqual(boolValue(true));
    expect(value(unaryOperation('Not', strValue('x'), span))).toEqual(boolValue(false));
  });

  it('raises TypeError for a unary minus on a string', () => {
    expect(error(unaryOperation('USub', strValue('x'), span))).toMatchObject({
      kind: 'TypeError',
      message: "bad operand type for unary -: 'str'",
    });
  });
});

describe('comparisons', () => {
  it('compares ints and floats by value, so 1 == 1.0 and True == 1', () => {
    expect(equalityOf(intValue(1), floatValue(1), 0)).toBe(true);
    expect(equalityOf(boolValue(true), intValue(1), 0)).toBe(true);
  });

  it('is False for nan under every ordering and equality', () => {
    const nan = floatValue(Number.NaN);
    const tests = (['Lt', 'LtE', 'Gt', 'GtE', 'Eq'] as const).map((op) =>
      compareOperation(op, nan, intValue(1), span)
    );
    expect(tests.map((test) => (test.ok ? test.value : null))).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(value(compareOperation('NotEq', nan, nan, span))).toBe(true);
  });

  it('orders strings lexically', () => {
    expect(value(compareOperation('Lt', strValue('apple'), strValue('banana'), span))).toBe(true);
    expect(value(compareOperation('GtE', strValue('b'), strValue('b'), span))).toBe(true);
  });

  it('raises TypeError with CPython text when ordering a string against an int', () => {
    expect(error(compareOperation('Lt', strValue('a'), intValue(1), span))).toMatchObject({
      kind: 'TypeError',
      message: "'<' not supported between instances of 'str' and 'int'",
    });
  });

  it('compares a tuple with a tuple by its items and never equal to a list', () => {
    expect(equalityOf(tupleValue([intValue(1)]), tupleValue([intValue(1)]), 0)).toBe(true);
    expect(equalityOf(tupleValue([intValue(1)]), listValue([intValue(1)]), 0)).toBe(false);
  });

  it('answers is and is not only for None', () => {
    expect(value(compareOperation('Is', NONE, NONE, span))).toBe(true);
    expect(value(compareOperation('IsNot', NONE, intValue(0), span))).toBe(true);
    expect(error(compareOperation('Is', intValue(1), intValue(1), span)).kind).toBe(
      'NotYetSupported'
    );
  });

  it('answers membership with in and not in', () => {
    expect(value(compareOperation('In', intValue(1), listValue([intValue(1)]), span))).toBe(true);
    expect(value(compareOperation('NotIn', intValue(1), listValue([intValue(1)]), span))).toBe(
      false
    );
  });
});
