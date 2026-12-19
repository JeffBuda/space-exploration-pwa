import type { Span } from '../ast/nodes';
import { errorAt, type PyError } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { NONE, numericOf, typeName, type Value } from './values';

/**
 * What a method call gives back: its value, and for a method that changes its receiver in Python, the receiver as it
 * is afterwards. The receiver itself is never changed (PB-125); the caller writes `updated` back to the place it came from.
 */
export interface MethodResult {
  readonly value: Value;
  readonly updated?: Value;
  /** True when the value is a new collection, which counts against the allocation budget. */
  readonly allocates?: boolean;
}

export type Method<Receiver extends Value> = (
  receiver: Receiver,
  args: readonly Value[],
  span: Span
) => Outcome<MethodResult>;

export const plain = (value: Value): Outcome<MethodResult> => ok({ value });

export const mutated = (value: Value, updated: Value): Outcome<MethodResult> =>
  ok({ value, updated });

/** A method that changes its receiver and returns None, like `append`. */
export const updates = (updated: Value): Outcome<MethodResult> => mutated(NONE, updated);

function plural(count: number): string {
  return count === 1 ? 'argument' : 'arguments';
}

/** The TypeError for a call with the wrong number of positional arguments, worded like CPython's. */
export function arityError(
  name: string,
  given: number,
  bounds: readonly [number, number],
  span: Span
): PyError | undefined {
  const [min, max] = bounds;
  if (given >= min && given <= max) {
    return undefined;
  }
  if (max === 0) {
    return errorAt('TypeError', `${name}() takes no arguments (${given} given)`, span);
  }
  if (min === max) {
    const exactly = min === 1 ? 'one argument' : `${min} arguments`;
    return errorAt('TypeError', `${name}() takes exactly ${exactly} (${given} given)`, span);
  }
  const message =
    given < min
      ? `${name} expected at least ${min} ${plural(min)}, got ${given}`
      : `${name} expected at most ${max} ${plural(max)}, got ${given}`;
  return errorAt('TypeError', message, span);
}

/** An argument that must be an int (a bool counts), as `list.insert(i, x)` takes its index. */
export function intArgument(value: Value, span: Span): Outcome<number> {
  const numeric = numericOf(value);
  return numeric === undefined || numeric.isFloat
    ? fail(
        errorAt(
          'TypeError',
          `'${typeName(value)}' object cannot be interpreted as an integer`,
          span
        )
      )
    : ok(numeric.value);
}

/** An optional int argument: missing or None gives the fallback. */
export function optionalInt(
  args: readonly Value[],
  at: number,
  fallback: number,
  span: Span
): Outcome<number> {
  const value = args.length > at ? args[at] : NONE;
  return value.type === 'None' ? ok(fallback) : intArgument(value, span);
}

/** `slice`-style clamping: a negative position counts from the end, then both ends are held inside 0..length. */
export function clampIndex(index: number, length: number): number {
  const shifted = index < 0 ? index + length : index;
  return Math.min(Math.max(shifted, 0), length);
}
