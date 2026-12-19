import { describe, expect, it } from 'vitest';
import {
  boolValue,
  floatValue,
  intValue,
  isIntInRange,
  NONE,
  numericOf,
  strValue,
  truthy,
  tupleValue,
  typeName,
  listValue,
} from './values';

/**
 * Charter (LANGUAGE.md sections 3 and 8, PB-045): an int and a float are both numbers in JavaScript, so the value
 * carries its tag; a bool counts as an int in arithmetic; truthiness follows Python; an int is legal only inside
 * +/-(2^53 - 1) and never holds a negative zero; a builtin is a value with CPython's type name.
 * Oracle: CPython's bool() and type().__name__ for each value.
 */

describe('value tags and types', () => {
  it('keeps the int and float tags apart, so the same number can be printed differently', () => {
    expect(intValue(2)).not.toEqual(floatValue(2));
    expect(numericOf(floatValue(2.5))).toEqual({ isFloat: true, value: 2.5 });
    expect(numericOf(intValue(2))).toEqual({ isFloat: false, value: 2 });
  });

  it('counts a bool as an int in arithmetic, so True + True is 2', () => {
    expect(numericOf(boolValue(true))).toEqual({ isFloat: false, value: 1 });
    expect(numericOf(boolValue(false))).toEqual({ isFloat: false, value: 0 });
  });

  it('gives no number for None, a string or a collection', () => {
    expect(numericOf(NONE)).toBeUndefined();
    expect(numericOf(strValue('1'))).toBeUndefined();
    expect(numericOf(listValue([]))).toBeUndefined();
  });

  it('never holds a negative zero in an int, but keeps it in a float', () => {
    expect(Object.is(numericOf(intValue(-0))?.value, 0)).toBe(true);
    expect(Object.is(numericOf(floatValue(-0))?.value, -0)).toBe(true);
  });

  it('names each type the way CPython does in its messages', () => {
    expect(typeName(NONE)).toBe('NoneType');
    expect(typeName(boolValue(true))).toBe('bool');
    expect(typeName(intValue(1))).toBe('int');
    expect(typeName(floatValue(1))).toBe('float');
    expect(typeName(strValue('a'))).toBe('str');
    expect(typeName(listValue([]))).toBe('list');
    expect(typeName(tupleValue([]))).toBe('tuple');
    expect(typeName({ type: 'builtin', name: 'round' })).toBe('builtin_function_or_method');
  });
});

describe('truthiness', () => {
  it('treats None, False, zero, 0.0, the empty string and the empty collections as false', () => {
    const falsy = [
      NONE,
      boolValue(false),
      intValue(0),
      floatValue(0),
      strValue(''),
      listValue([]),
      tupleValue([]),
    ];
    expect(falsy.map(truthy)).toEqual(falsy.map(() => false));
  });

  it('treats every other value as true, including nan and a one-item tuple', () => {
    const truthyValues = [
      boolValue(true),
      intValue(-1),
      floatValue(Number.NaN),
      strValue('0'),
      listValue([NONE]),
      tupleValue([NONE]),
      { type: 'builtin', name: 'round' } as const,
    ];
    expect(truthyValues.map(truthy)).toEqual(truthyValues.map(() => true));
  });
});

describe('the int range (PB-045)', () => {
  it('accepts exactly the integers from -(2^53 - 1) to 2^53 - 1', () => {
    expect(isIntInRange(Number.MAX_SAFE_INTEGER)).toBe(true);
    expect(isIntInRange(-Number.MAX_SAFE_INTEGER)).toBe(true);
    expect(isIntInRange(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
    expect(isIntInRange(-(Number.MAX_SAFE_INTEGER + 1))).toBe(false);
  });

  it('rejects a fraction, because an int is always a whole number', () => {
    expect(isIntInRange(1.5)).toBe(false);
  });
});
