import type { Span } from '../../ast/nodes';
import { textLength } from '../text';
import { rangeLength } from '../rangeMath';
import { errorAt } from '../errors';
import { fail, ok, type Outcome } from '../outcome';
import { typeName, type Value } from '../values';

/** The largest integer PyBot holds exactly (PB-045). */
export const MAX_SAFE = 9007199254740991n;

/** An index argument, read the way CPython's `_index` reads it: an int or a bool, never a float (LANGUAGE.md section 6). */
export function indexArg(value: Value, span: Span): Outcome<number> {
  if (value.type === 'int') {
    return ok(value.value);
  }
  if (value.type === 'bool') {
    return ok(value.value ? 1 : 0);
  }
  const message = `'${typeName(value)}' object cannot be interpreted as an integer`;
  return fail(errorAt('TypeError', message, span));
}

/** A real argument, an int, a bool or a float, which uniform takes as a number. */
export function realArg(value: Value, span: Span): Outcome<number> {
  if (value.type === 'int' || value.type === 'float') {
    return ok(value.value);
  }
  if (value.type === 'bool') {
    return ok(value.value ? 1 : 0);
  }
  return fail(errorAt('TypeError', `must be real number, not ${typeName(value)}`, span));
}

/** True for an int or a bool, the two values that are integers in Python's arithmetic. */
export function isIntegral(value: Value): boolean {
  return value.type === 'int' || value.type === 'bool';
}

/** A result that PyBot can hold: past the int range it is an OverflowError, never a rounded answer (PB-045). */
export function safeInt(value: bigint, span: Span): Outcome<number> {
  return value <= MAX_SAFE && value >= -MAX_SAFE
    ? ok(Number(value))
    : fail(errorAt('OverflowError', 'the random result is outside PyBot integers', span));
}

/** The length of a list, tuple, str or range, or undefined for any other value. */
export function lengthOf(value: Value): number | undefined {
  if (value.type === 'list' || value.type === 'tuple') {
    return value.items.length;
  }
  if (value.type === 'str') {
    return textLength(value.value);
  }
  return value.type === 'range' ? rangeLength(value) : undefined;
}
