import type { Span } from '../ast/nodes';
import { errorAt } from './errors';
import { formatFloat } from './floatFormat';
import { intResult } from './numericOperations';
import { fail, ok, type Outcome } from './outcome';
import {
  boolValue,
  floatValue,
  intValue,
  numericOf,
  strValue,
  truthy,
  typeName,
  type Value,
} from './values';

/** A builtin: positional arguments in, a value or a fault out (LANGUAGE.md section 5). */
export type Conversion = (args: readonly Value[], span: Span) => Outcome<Value>;

/** The first argument, or undefined when the call has none. */
function firstOf(args: readonly Value[]): Value | undefined {
  return args.length === 0 ? undefined : args[0];
}

function typeError(message: string, span: Span): Outcome<never> {
  return fail(errorAt('TypeError', message, span));
}

function notRunYet(message: string, span: Span): Outcome<never> {
  return fail(errorAt('NotYetSupported', message, span));
}

/** The int a whole-valued float stands for. CPython refuses nan and infinity; PyBot also refuses past 2^53 - 1. */
function wholeToInt(whole: number, span: Span): Outcome<Value> {
  if (Number.isNaN(whole)) {
    return fail(errorAt('ValueError', 'cannot convert float NaN to integer', span));
  }
  if (!Number.isFinite(whole)) {
    return fail(errorAt('OverflowError', 'cannot convert float infinity to integer', span));
  }
  return intResult(whole, span);
}

/** Rounds a half to the nearest even whole number, as Python's `round` does; nan and infinity pass through. */
function roundHalfEven(value: number): number {
  const floor = Math.floor(value);
  const fraction = value - floor;
  if (fraction !== 0.5) {
    return fraction < 0.5 ? floor : floor + 1;
  }
  return floor % 2 === 0 ? floor : floor + 1;
}

/** `round(x)`: one argument only, because `round(x, n)` could differ in the last digit (PB-138). */
export const toRound: Conversion = (args, span) => {
  const value = firstOf(args);
  if (value === undefined) {
    return typeError("round() missing required argument 'number' (pos 1)", span);
  }
  if (args.length === 2) {
    return notRunYet('PyBot runs round(x) with one argument only', span);
  }
  if (args.length > 2) {
    return typeError(`round() takes at most 2 arguments (${args.length} given)`, span);
  }
  const numeric = numericOf(value);
  if (numeric === undefined) {
    return typeError(`type ${typeName(value)} doesn't define __round__ method`, span);
  }
  return numeric.isFloat
    ? wholeToInt(roundHalfEven(numeric.value), span)
    : ok(intValue(numeric.value));
};

/** Digits with an optional sign, the strict decimal form (LANGUAGE.md section 3): no spaces, no `_`, no base prefix. */
const isDecimalInt = (text: string): boolean => /^[+-]?\d+$/.test(text);
const isDecimalFloat = (text: string): boolean =>
  /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(text);

function intFromText(text: string, span: Span): Outcome<Value> {
  return isDecimalInt(text)
    ? intResult(Number(text), span)
    : fail(errorAt('ValueError', `invalid literal for int() with base 10: '${text}'`, span));
}

function intFrom(value: Value, span: Span): Outcome<Value> {
  const numeric = numericOf(value);
  if (numeric !== undefined) {
    return numeric.isFloat
      ? wholeToInt(Math.trunc(numeric.value), span)
      : ok(intValue(numeric.value));
  }
  return value.type === 'str'
    ? intFromText(value.value, span)
    : typeError(
        `int() argument must be a string, a bytes-like object or a real number, not '${typeName(value)}'`,
        span
      );
}

/** `int(x)`: truncates a float toward zero and parses decimal text. A base is not run in v1. */
export const toInt: Conversion = (args, span) => {
  const value = firstOf(args);
  if (args.length > 2) {
    return typeError(`int() takes at most 2 arguments (${args.length} given)`, span);
  }
  if (args.length === 2) {
    return notRunYet('PyBot runs int(x) with one argument only', span);
  }
  return value === undefined ? ok(intValue(0)) : intFrom(value, span);
};

function floatFromText(text: string, span: Span): Outcome<Value> {
  return isDecimalFloat(text)
    ? ok(floatValue(Number(text)))
    : fail(errorAt('ValueError', `could not convert string to float: '${text}'`, span));
}

function floatFrom(value: Value, span: Span): Outcome<Value> {
  const numeric = numericOf(value);
  if (numeric !== undefined) {
    return ok(floatValue(numeric.value));
  }
  return value.type === 'str'
    ? floatFromText(value.value, span)
    : typeError(
        `float() argument must be a string or a real number, not '${typeName(value)}'`,
        span
      );
}

/** `float(x)`: converts a number or parses decimal text; an int is exact because it is below 2^53. */
export const toFloat: Conversion = (args, span) => {
  const value = firstOf(args);
  if (args.length > 1) {
    return typeError(`float expected at most 1 argument, got ${args.length}`, span);
  }
  return value === undefined ? ok(floatValue(0)) : floatFrom(value, span);
};

/** The text of a value that has plain text; lists, tuples and functions have none yet. */
function textOf(value: Value): string | undefined {
  if (value.type === 'None') {
    return 'None';
  }
  if (value.type === 'bool') {
    return value.value ? 'True' : 'False';
  }
  return value.type === 'str' ? value.value : numberText(value);
}

function numberText(value: Value): string | undefined {
  if (value.type === 'int') {
    return String(value.value);
  }
  return value.type === 'float' ? formatFloat(value.value) : undefined;
}

/** `str(x)`. Python's second and third arguments decode bytes, which PyBot does not have, so they are a TypeError. */
export const toStr: Conversion = (args, span) => {
  const value = firstOf(args);
  if (value === undefined) {
    return ok(strValue(''));
  }
  if (args.length > 1) {
    return typeError(
      value.type === 'str'
        ? 'decoding str is not supported'
        : `decoding to str: need a bytes-like object, ${typeName(value)} found`,
      span
    );
  }
  const text = textOf(value);
  return text === undefined
    ? notRunYet(`PyBot cannot turn a ${typeName(value)} into text yet`, span)
    : ok(strValue(text));
};

/** `bool(x)` is truthiness. */
export const toBool: Conversion = (args, span) => {
  const value = firstOf(args);
  if (args.length > 1) {
    return typeError(`bool expected at most 1 argument, got ${args.length}`, span);
  }
  return ok(boolValue(value !== undefined && truthy(value)));
};
