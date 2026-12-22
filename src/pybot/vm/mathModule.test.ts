import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { evaluateMain, type RunOutcome } from './run';
import { floatValue, intValue, type Value } from './values';

/**
 * Charter S2-4, the math module (L1, L2, L5, L6; LANGUAGE.md section 6). The whitelisted members of `math`: the
 * functions floor, ceil, sqrt and fabs, and the constants inf and pi.
 * Behaviours: floor and ceil give an int for a whole result; sqrt and fabs give a float; the constants are floats.
 * Hostile: a non-number argument (TypeError), the wrong number of arguments (TypeError), a negative sqrt (ValueError),
 * floor of infinity (OverflowError), and floor of NaN (ValueError).
 * Oracle: CPython 3.12 results and messages for the same calls.
 */

/** Runs `return <expression>` in a script that imports math, so the expression can name math members. */
const runMath = (expression: string): RunOutcome =>
  evaluateMain(assertAccepted(`import math\n\ndef main():\n    return ${expression}\n`));

/** The value of a math expression; fails the test when it raises. */
const evaluates = (expression: string): Value => {
  const outcome = runMath(expression);
  if (outcome.status !== 'returned') {
    const detail = outcome.status === 'raised' ? outcome.error.message : 'paused';
    throw new Error(`expected ${expression} to return, but it ${detail}`);
  }
  return outcome.value;
};

/** The fault a math expression raises; fails the test when it returns. */
const faultOf = (expression: string) => {
  const outcome = runMath(expression);
  if (outcome.status !== 'raised') {
    throw new Error(`expected ${expression} to raise`);
  }
  return outcome.error;
};

describe('floor and ceil give the whole number as an int', () => {
  it('rounds down and up', () => {
    expect(evaluates('math.floor(2.7)')).toEqual(intValue(2));
    expect(evaluates('math.floor(-2.5)')).toEqual(intValue(-3));
    expect(evaluates('math.ceil(2.1)')).toEqual(intValue(3));
  });

  it('leaves an int argument as it is', () => {
    expect(evaluates('math.floor(7)')).toEqual(intValue(7));
  });

  it('refuses infinity, which is no whole number', () => {
    expect(faultOf('math.floor(math.inf)').kind).toBe('OverflowError');
  });

  it('refuses NaN, which is no whole number', () => {
    expect(faultOf('math.floor(math.inf - math.inf)')).toMatchObject({
      kind: 'ValueError',
      message: 'cannot convert float NaN to integer',
    });
  });
});

describe('sqrt and fabs give a float', () => {
  it('takes the square root of a non-negative number', () => {
    expect(evaluates('math.sqrt(16)')).toEqual(floatValue(4));
  });

  it('refuses a negative square root as a domain error', () => {
    expect(faultOf('math.sqrt(-1)')).toMatchObject({
      kind: 'ValueError',
      message: 'math domain error',
    });
  });

  it('takes the absolute value as a float', () => {
    expect(evaluates('math.fabs(-3)')).toEqual(floatValue(3));
  });
});

describe('the constants and the arguments', () => {
  it('gives pi and inf as floats', () => {
    expect(evaluates('math.pi')).toEqual(floatValue(Math.PI));
    expect(evaluates('math.inf')).toEqual(floatValue(Infinity));
  });

  it('refuses a call with the wrong number of arguments', () => {
    expect(faultOf('math.floor()')).toMatchObject({
      kind: 'TypeError',
      message: 'floor() takes exactly one argument (0 given)',
    });
  });

  it('refuses a text argument as not a real number', () => {
    expect(faultOf("math.sqrt('x')")).toMatchObject({
      kind: 'TypeError',
      message: 'must be real number, not str',
    });
  });
});
