import { describe, expect, it } from 'vitest';
import { evaluates, faultOf, runAccepted } from '../../../tests/pybot/support/runAssert';
import { boolValue, floatValue, intValue, strValue } from './values';

/**
 * Charter S2-2 (L1, LANGUAGE.md section 3 "Numbers in detail", PB-045, PB-138): numbers behave exactly like Python's.
 * Behaviours: `//` rounds toward minus infinity and `%` takes the divisor's sign, for ints and floats, and the result
 * is a float as soon as one operand is; `**` stays an exact int and works only for an int base with an int exponent of
 * 0 or more; any int result outside +/-(2^53 - 1) is OverflowError; `/=`, `//=`, `%=` update like their operators;
 * `1 == 1.0`, ordering is exact between ints and floats and nan-safe; zero, 0.0 and -0.0 are falsy and nan is truthy;
 * an int never holds a negative zero.
 * Hostile: the largest safe int plus, minus and times; zero divisors of every kind; a float or negative exponent; nan
 * and infinity as operands (built from 1e308 * 10, since a script has no inf literal).
 * Oracle: CPython 3.12 results and error types; the golden corpus repeats the arithmetic with CPython's own output.
 */

const INF = '(1e308 * 10)';
const NAN = `(${INF} - ${INF})`;

describe('floor division // rounds toward minus infinity', () => {
  it('floors ints, so -7 // 2 is -4 and 7 // -2 is -4', () => {
    expect(evaluates('7 // 2')).toEqual(intValue(3));
    expect(evaluates('-7 // 2')).toEqual(intValue(-4));
    expect(evaluates('7 // -2')).toEqual(intValue(-4));
    expect(evaluates('-7 // -2')).toEqual(intValue(3));
  });

  it('gives a float when either operand is a float, so 10 // 4.0 is 2.0', () => {
    expect(evaluates('10 // 4.0')).toEqual(floatValue(2));
    expect(evaluates('-7.5 // 2')).toEqual(floatValue(-4));
    expect(evaluates('7 // -2.0')).toEqual(floatValue(-4));
  });

  it('counts a bool as its int and keeps the result an int', () => {
    expect(evaluates('True // 2')).toEqual(intValue(0));
    expect(evaluates('7 // True')).toEqual(intValue(7));
  });

  it('keeps -9007199254740991 // -1 inside the safe range', () => {
    expect(evaluates('-9007199254740991 // -1')).toEqual(intValue(9007199254740991));
  });
});

describe('modulo % takes the sign of the divisor', () => {
  it('follows the divisor for ints, so -7 % 3 is 2 and 7 % -3 is -2', () => {
    expect(evaluates('-7 % 3')).toEqual(intValue(2));
    expect(evaluates('7 % -3')).toEqual(intValue(-2));
    expect(evaluates('-7 % -3')).toEqual(intValue(-1));
    expect(evaluates('6 % -3')).toEqual(intValue(0));
  });

  it('gives a float for float operands, with CPython remainders', () => {
    expect(evaluates('7.5 % 2')).toEqual(floatValue(1.5));
    expect(evaluates('-7.5 % 2')).toEqual(floatValue(0.5));
    expect(evaluates('5 % 5.0')).toEqual(floatValue(0));
  });

  it('keeps the sign of a zero remainder in a float, as CPython does: 5 % -5.0 is -0.0', () => {
    expect(evaluates('str(5 % -5.0)')).toEqual(strValue('-0.0'));
    expect(evaluates('str(-5.0 % 5)')).toEqual(strValue('0.0'));
  });

  it('counts a bool as its int', () => {
    expect(evaluates('5 % True')).toEqual(intValue(0));
  });
});

describe('power ** is an exact int for an int base and an exponent of 0 or more', () => {
  it('computes small powers exactly and keeps them ints', () => {
    expect(evaluates('2 ** 10')).toEqual(intValue(1024));
    expect(evaluates('(-2) ** 3')).toEqual(intValue(-8));
    expect(evaluates('0 ** 0')).toEqual(intValue(1));
    expect(evaluates('7 ** 0')).toEqual(intValue(1));
    expect(evaluates('True ** 2')).toEqual(intValue(1));
  });

  it('binds tighter than a unary minus on its left, as in Python: -2 ** 2 is -4', () => {
    expect(evaluates('-2 ** 2')).toEqual(intValue(-4));
  });

  it('reaches 2 ** 52 and 3 ** 33 exactly', () => {
    expect(evaluates('2 ** 52')).toEqual(intValue(4503599627370496));
    expect(evaluates('3 ** 33')).toEqual(intValue(5559060566555523));
  });

  it('raises OverflowError the moment the result leaves the safe range', () => {
    expect(faultOf('2 ** 53')).toMatchObject({ kind: 'OverflowError' });
    expect(faultOf('(-2) ** 53')).toMatchObject({ kind: 'OverflowError' });
    expect(faultOf('10 ** 16')).toMatchObject({ kind: 'OverflowError' });
  });

  it.each(['2 ** -1', '2.0 ** 2', '2 ** 0.5', '2 ** 2.0', '0 ** -1'])(
    'refuses %s, which PyBot does not run, and points at math.sqrt or plain multiplication',
    (expression) => {
      const fault = faultOf(expression);
      expect(fault.kind).toBe('NotYetSupported');
      expect(fault.message).toContain('math.sqrt');
    }
  );
});

describe('zero divisors raise ZeroDivisionError with CPython text', () => {
  it.each([
    ['1 / 0', 'division by zero'],
    ['1 // 0', 'integer division or modulo by zero'],
    ['1 % 0', 'integer modulo by zero'],
    ['1.0 / 0', 'float division by zero'],
    ['1.0 // 0', 'float floor division by zero'],
    ['1 // 0.0', 'float floor division by zero'],
    ['1.0 % 0', 'float modulo'],
    ['1 % 0.0', 'float modulo'],
  ])('%s says "%s"', (expression, message) => {
    expect(faultOf(expression)).toMatchObject({ kind: 'ZeroDivisionError', message });
  });

  it('treats -0.0 as a zero divisor', () => {
    expect(faultOf('1 // -0.0').kind).toBe('ZeroDivisionError');
  });
});

describe('int results are checked against +/-(2^53 - 1)', () => {
  it('allows the largest safe int and its negative', () => {
    expect(evaluates('9007199254740991')).toEqual(intValue(9007199254740991));
    expect(evaluates('-9007199254740991 + 0')).toEqual(intValue(-9007199254740991));
  });

  it.each([
    '9007199254740991 + 1',
    '-9007199254740991 - 1',
    '9007199254740991 * 2',
    '94906266 * 94906266',
    '9007199254740992',
  ])('raises OverflowError for %s', (expression) => {
    expect(faultOf(expression).kind).toBe('OverflowError');
  });

  it('lets a float leave the int range without a fault, because floats have no such limit', () => {
    expect(evaluates('9007199254740991.0 + 2')).toEqual(floatValue(9007199254740992));
  });

  it('gives infinity for a float overflow, as Python does for + - *, and nan for inf - inf', () => {
    expect(evaluates(`str(${INF})`)).toEqual(strValue('inf'));
    expect(evaluates(`str(-${INF})`)).toEqual(strValue('-inf'));
    expect(evaluates(`str(${NAN})`)).toEqual(strValue('nan'));
  });
});

describe('an int never holds a negative zero', () => {
  it('turns 0 * -5, 0 // -3 and 6 % -3 into a plain int 0', () => {
    expect(evaluates('0 * -5')).toEqual(intValue(0));
    expect(evaluates('0 // -3')).toEqual(intValue(0));
    expect(evaluates('6 % -3')).toEqual(intValue(0));
  });

  it('so float(0 * -5) prints 0.0 and not -0.0', () => {
    expect(evaluates('str(float(0 * -5))')).toEqual(strValue('0.0'));
  });
});

describe('augmented assignment uses the same operators', () => {
  function afterwards(statements: string): unknown {
    const outcome = runAccepted(`def main():\n    x = 7\n${statements}    return x\n`);
    if (outcome.status === 'returned') return outcome.value;
    return outcome.status === 'raised' ? outcome.error : outcome.pause;
  }

  it('updates with //=, %= and /=', () => {
    expect(afterwards('    x //= 2\n')).toEqual(intValue(3));
    expect(afterwards('    x %= 4\n')).toEqual(intValue(3));
    expect(afterwards('    x /= 2\n')).toEqual(floatValue(3.5));
    expect(afterwards('    x -= 10\n    x //= 2\n')).toEqual(intValue(-2));
  });

  it('raises ZeroDivisionError from //= and %= with the operators text', () => {
    expect(afterwards('    x //= 0\n')).toMatchObject({
      kind: 'ZeroDivisionError',
      message: 'integer division or modulo by zero',
    });
    expect(afterwards('    x %= 0\n')).toMatchObject({
      kind: 'ZeroDivisionError',
      message: 'integer modulo by zero',
    });
  });
});

describe('comparisons between ints and floats are exact and nan-safe', () => {
  it('equates 1 and 1.0 and True and 1', () => {
    expect(evaluates('1 == 1.0')).toEqual(boolValue(true));
    expect(evaluates('True == 1')).toEqual(boolValue(true));
    expect(evaluates('2 != 2.0')).toEqual(boolValue(false));
  });

  it('compares the largest safe int exactly with floats', () => {
    expect(evaluates('9007199254740991 == 9007199254740991.0')).toEqual(boolValue(true));
    expect(evaluates('9007199254740991 < 9007199254740992.0')).toEqual(boolValue(true));
    expect(evaluates('9007199254740991 > 9007199254740990.0')).toEqual(boolValue(true));
  });

  it('keeps 0.1 + 0.2 apart from 0.3', () => {
    expect(evaluates('0.1 + 0.2 == 0.3')).toEqual(boolValue(false));
    expect(evaluates('0.1 + 0.2 > 0.3')).toEqual(boolValue(true));
  });

  it('makes every comparison with nan False, except !=', () => {
    expect(evaluates(`${NAN} == ${NAN}`)).toEqual(boolValue(false));
    expect(evaluates(`${NAN} != ${NAN}`)).toEqual(boolValue(true));
    expect(evaluates(`${NAN} < 1`)).toEqual(boolValue(false));
    expect(evaluates(`${NAN} >= 1`)).toEqual(boolValue(false));
  });

  it('orders infinity above every int and chains comparisons across ints and floats', () => {
    expect(evaluates(`9007199254740991 < ${INF}`)).toEqual(boolValue(true));
    expect(evaluates('0 < 1.5 < 2')).toEqual(boolValue(true));
    expect(evaluates('0 < 2.5 < 2')).toEqual(boolValue(false));
  });
});

describe('truthiness of numbers', () => {
  it('treats 0, 0.0 and -0.0 as false', () => {
    expect(evaluates('not 0')).toEqual(boolValue(true));
    expect(evaluates('not 0.0')).toEqual(boolValue(true));
    expect(evaluates('not -0.0')).toEqual(boolValue(true));
  });

  it('treats any other number as true, nan included', () => {
    expect(evaluates('not 0.1')).toEqual(boolValue(false));
    expect(evaluates('not -3')).toEqual(boolValue(false));
    expect(evaluates(`not ${NAN}`)).toEqual(boolValue(false));
  });

  it('returns the deciding operand of and and or, so 0.0 or 5 is 5 and 0.0 and 5 is 0.0', () => {
    expect(evaluates('0.0 or 5')).toEqual(intValue(5));
    expect(evaluates('0.0 and 5')).toEqual(floatValue(0));
    expect(evaluates(`${NAN} and 7`)).toEqual(intValue(7));
  });
});
