import { describe, expect, it } from 'vitest';
import { evaluates, faultOf, raisedBy } from '../../../tests/pybot/support/runAssert';
import { boolValue, floatValue, intValue, strValue } from './values';

/**
 * Charter S2-2 (L1, LANGUAGE.md section 3 "Numbers in detail", section 5, PB-045, PB-138, PB-139): `round`, `int`,
 * `float`, `str` and `bool` convert like Python's.
 * Behaviours: `round(x)` rounds halves to the nearest even number and returns an int; `int(x)` truncates toward zero;
 * `int("12")` and `float("1.5")` parse a strict decimal string (an optional sign and ASCII digits, plus a fraction and
 * an exponent for float) and every other string is ValueError, including the spaced, underscored, `inf` and `nan`
 * forms that Python also takes; `str(x)` of a float is CPython's repr; `bool(x)` is truthiness; a call with no
 * argument gives the zero value; a result outside +/-(2^53 - 1) is OverflowError.
 * Hostile: the halves around zero, 0.49999999999999994, the 2^53 edge, nan, infinity, strings Python accepts but a
 * strict parse must not, a list or None as the argument, the wrong number of arguments.
 * Oracle: CPython 3.12 results (printed by `python3.12`); the faults for strings Python accepts are hand-written from
 * the story text because PyBot is deliberately stricter there.
 */

const INF = '(1e308 * 10)';
const NAN = `(${INF} - ${INF})`;

describe('round rounds halves to the nearest even number and returns an int', () => {
  it.each([
    ['0.5', 0],
    ['1.5', 2],
    ['2.5', 2],
    ['3.5', 4],
    ['-0.5', 0],
    ['-1.5', -2],
    ['-2.5', -2],
    ['2.4', 2],
    ['2.6', 3],
    ['-2.6', -3],
    ['0.49999999999999994', 0],
    ['2.5000000000000004', 3],
    ['-0.0', 0],
    ['1e15', 1000000000000000],
    ['1000000000000000.5', 1000000000000000],
    ['1234567.5', 1234568],
    ['-1234567.5', -1234568],
    ['4503599627370497.0', 4503599627370497],
    ['9007199254740991.0', 9007199254740991],
    ['7', 7],
    ['True', 1],
  ])('round(%s) is the int %d', (argument, expected) => {
    expect(evaluates(`round(${argument})`)).toEqual(intValue(expected));
  });

  it('raises ValueError for nan and OverflowError for infinity, with CPython text', () => {
    expect(faultOf(`round(${NAN})`)).toMatchObject({
      kind: 'ValueError',
      message: 'cannot convert float NaN to integer',
    });
    expect(faultOf(`round(${INF})`)).toMatchObject({
      kind: 'OverflowError',
      message: 'cannot convert float infinity to integer',
    });
  });

  it('raises OverflowError when the int result leaves the safe range', () => {
    expect(faultOf('round(9007199254740992.0)').kind).toBe('OverflowError');
    expect(faultOf('round(1e300)').kind).toBe('OverflowError');
    expect(faultOf('round(-1e20)').kind).toBe('OverflowError');
  });

  it.each(['"a"', 'None', '[1]', '(1, 2)'])('raises TypeError for round(%s)', (argument) => {
    expect(faultOf(`round(${argument})`).kind).toBe('TypeError');
  });
});

describe('round called through another name still guards its argument count', () => {
  const via = (call: string): ReturnType<typeof raisedBy> =>
    raisedBy(`def main():\n    f = round\n    return ${call}\n`);

  it('raises TypeError for no argument and for three', () => {
    expect(via('f()').kind).toBe('TypeError');
    expect(via('f(1, 2, 3)').kind).toBe('TypeError');
  });

  it('refuses a second argument, which PyBot v1 does not run', () => {
    expect(via('f(2.675, 2)').kind).toBe('NotYetSupported');
  });
});

describe('int() truncates toward zero and parses strict decimal text', () => {
  it.each([
    ['2.9', 2],
    ['-2.9', -2],
    ['-0.5', 0],
    ['True', 1],
    ['5', 5],
    ['1e15', 1000000000000000],
    ['-1e15', -1000000000000000],
    ['9007199254740991.0', 9007199254740991],
    ['"12"', 12],
    ['"-12"', -12],
    ['"+7"', 7],
    ['"007"', 7],
    ['"-0"', 0],
  ])('int(%s) is the int %d', (argument, expected) => {
    expect(evaluates(`int(${argument})`)).toEqual(intValue(expected));
  });

  it('gives 0 for no argument', () => {
    expect(evaluates('int()')).toEqual(intValue(0));
  });

  it.each(['"1.5"', '""', '"abc"', '"0x10"', '"1e5"', '" 1"', '"1 "', '"1_0"', '"--1"', '"+"'])(
    'raises ValueError for the string %s',
    (argument) => {
      const fault = faultOf(`int(${argument})`);
      expect(fault.kind).toBe('ValueError');
      expect(fault.message).toContain('invalid literal for int() with base 10');
    }
  );

  it('raises OverflowError for a string or float outside the safe range', () => {
    expect(faultOf('int("9007199254740992")').kind).toBe('OverflowError');
    expect(faultOf('int(1e20)').kind).toBe('OverflowError');
    expect(faultOf('int(-1e20)').kind).toBe('OverflowError');
  });

  it('raises ValueError for nan and OverflowError for infinity', () => {
    expect(faultOf(`int(${NAN})`)).toMatchObject({
      kind: 'ValueError',
      message: 'cannot convert float NaN to integer',
    });
    expect(faultOf(`int(${INF})`)).toMatchObject({
      kind: 'OverflowError',
      message: 'cannot convert float infinity to integer',
    });
  });

  it('raises TypeError for None and a list, with CPython text', () => {
    expect(faultOf('int(None)')).toMatchObject({
      kind: 'TypeError',
      message:
        "int() argument must be a string, a bytes-like object or a real number, not 'NoneType'",
    });
    expect(faultOf('int([])').kind).toBe('TypeError');
  });

  it('refuses a base, which PyBot v1 does not run, and raises TypeError for three arguments', () => {
    expect(faultOf('int("11", 2)').kind).toBe('NotYetSupported');
    expect(faultOf('int(1, 2, 3)').kind).toBe('TypeError');
  });
});

describe('float() converts numbers and parses strict decimal text', () => {
  it.each([
    ['3', 3],
    ['True', 1],
    ['2.5', 2.5],
    ['"1.5"', 1.5],
    ['"-1.5"', -1.5],
    ['"+.5"', 0.5],
    ['"5."', 5],
    ['"1e5"', 100000],
    ['"1E-2"', 0.01],
    ['"007.50"', 7.5],
    ['"12"', 12],
  ])('float(%s) is the float %d', (argument, expected) => {
    expect(evaluates(`float(${argument})`)).toEqual(floatValue(expected));
  });

  it('gives 0.0 for no argument', () => {
    expect(evaluates('float()')).toEqual(floatValue(0));
  });

  it('reads a string beyond the double range as infinity, as Python does', () => {
    expect(evaluates('str(float("1e400"))')).toEqual(strValue('inf'));
  });

  it.each([
    '""',
    '" 1.5"',
    '"1.5 "',
    '"1_0.5"',
    '"inf"',
    '"nan"',
    '"abc"',
    '"1.5.2"',
    '"1e"',
    '"--1"',
    '"0x10"',
    '"1,5"',
    '"."',
    '"e5"',
    '"+"',
  ])('raises ValueError for the string %s', (argument) => {
    const fault = faultOf(`float(${argument})`);
    expect(fault.kind).toBe('ValueError');
    expect(fault.message).toContain('could not convert string to float');
  });

  it('raises TypeError for None and a list, with CPython text', () => {
    expect(faultOf('float(None)')).toMatchObject({
      kind: 'TypeError',
      message: "float() argument must be a string or a real number, not 'NoneType'",
    });
    expect(faultOf('float([])').kind).toBe('TypeError');
  });

  it('raises TypeError for two arguments', () => {
    expect(faultOf('float(1, 2)')).toMatchObject({
      kind: 'TypeError',
      message: 'float expected at most 1 argument, got 2',
    });
  });
});

describe('str() gives CPython text for the values PyBot has', () => {
  it.each([
    ['1', '1'],
    ['-5', '-5'],
    ['9007199254740991', '9007199254740991'],
    ['True', 'True'],
    ['False', 'False'],
    ['None', 'None'],
    ['1.0', '1.0'],
    ['2.5', '2.5'],
    ['1e16', '1e+16'],
    ['1.5e-7', '1.5e-07'],
    ['0.1 + 0.2', '0.30000000000000004'],
    ['-0.0', '-0.0'],
    ['100.0', '100.0'],
    ['"abc"', 'abc'],
    ['""', ''],
    ['4 / 2', '2.0'],
    ['4 // 2', '2'],
  ])('str(%s) is %j', (argument, expected) => {
    expect(evaluates(`str(${argument})`)).toEqual(strValue(expected));
  });

  it('gives the empty string for no argument', () => {
    expect(evaluates('str()')).toEqual(strValue(''));
  });

  it('refuses to print a list, a tuple or a function until their text exists, rather than guess', () => {
    expect(faultOf('str([1])').kind).toBe('NotYetSupported');
    expect(faultOf('str((1, 2))').kind).toBe('NotYetSupported');
    expect(faultOf('str(str)').kind).toBe('NotYetSupported');
  });

  it('raises TypeError for a second argument, as Python does without bytes', () => {
    expect(faultOf('str(1, "utf-8")').kind).toBe('TypeError');
    expect(faultOf('str("a", "utf-8")').kind).toBe('TypeError');
  });
});

describe('bool() is truthiness', () => {
  it.each(['0', '0.0', '-0.0', '""', 'None', 'False', '[]', '()'])(
    'bool(%s) is False',
    (argument) => {
      expect(evaluates(`bool(${argument})`)).toEqual(boolValue(false));
    }
  );

  it.each(['1', '-1', '0.1', '"a"', '"0"', '[0]', '(0,)', 'True', NAN])(
    'bool(%s) is True',
    (argument) => {
      expect(evaluates(`bool(${argument})`)).toEqual(boolValue(true));
    }
  );

  it('gives False for no argument and raises TypeError for two', () => {
    expect(evaluates('bool()')).toEqual(boolValue(false));
    expect(faultOf('bool(1, 2)')).toMatchObject({
      kind: 'TypeError',
      message: 'bool expected at most 1 argument, got 2',
    });
  });
});
