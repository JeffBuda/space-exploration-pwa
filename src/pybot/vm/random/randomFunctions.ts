import type { Span } from '../../ast/nodes';
import { errorAt } from '../errors';
import { getItem } from '../indexing';
import { fail, ok, type Outcome } from '../outcome';
import { floatValue, intValue, typeName, type Value } from '../values';
import { drawBits, drawFloat, type RandomState } from './mersenne';
import { indexArg, isIntegral, lengthOf, MAX_SAFE, realArg, safeInt } from './randomArgs';

/** What one random call hands back: its value, the generator after it, and the draws it made (each costs 5 instructions). */
export interface Counted<T> {
  readonly value: T;
  readonly state: RandomState;
  readonly draws: number;
}

/** A call's result. Only shuffle has `updated`: the list rebuilt in place, which the VM writes back to the list's name. */
export interface RandomResult extends Counted<Value> {
  readonly updated?: Value;
}

export type RandomCall = Outcome<RandomResult>;

/** The bounds of one randrange: values start, start + step, ... below stop. */
interface Bounds {
  readonly start: number;
  readonly stop: number;
  readonly step: number;
}

export function bitLength(n: number): number {
  return n.toString(2).length;
}

/** CPython's `_randbelow`: a uniform integer in [0, n) by rejection, one draw per attempt (LANGUAGE.md section 6). */
export function randbelow(state: RandomState, n: number): Counted<number> {
  const drawn = drawBits(state, bitLength(n));
  if (drawn.value < n) {
    return { value: drawn.value, state: drawn.state, draws: 1 };
  }
  const retried = randbelow(drawn.state, n);
  return { ...retried, draws: retried.draws + 1 };
}

/** `random()`: one draw, a float in [0, 1). */
export function randomCall(state: RandomState): RandomCall {
  const drawn = drawFloat(state);
  return ok({ value: floatValue(drawn.value), state: drawn.state, draws: 1 });
}

/** `uniform(a, b)` is `a + (b - a) * random()`; when both are ints, `b - a` is an int, so it must fit (PB-045). */
export function uniformCall(
  state: RandomState,
  [low, high]: readonly Value[],
  span: Span
): RandomCall {
  const first = realArg(low, span);
  const second = realArg(high, span);
  if (!first.ok) {
    return first;
  }
  if (!second.ok) {
    return second;
  }
  const width =
    isIntegral(low) && isIntegral(high)
      ? safeInt(BigInt(second.value) - BigInt(first.value), span)
      : ok(second.value - first.value);
  if (!width.ok) {
    return width;
  }
  const drawn = drawFloat(state);
  return ok({
    value: floatValue(first.value + width.value * drawn.value),
    state: drawn.state,
    draws: 1,
  });
}

/** `randint(a, b)` is `randrange(a, b + 1)`, so the top value must still be a PyBot int. */
export function randintCall(
  state: RandomState,
  [low, high]: readonly Value[],
  span: Span
): RandomCall {
  const first = indexArg(low, span);
  const second = indexArg(high, span);
  if (!first.ok) {
    return first;
  }
  if (!second.ok) {
    return second;
  }
  const top = safeInt(BigInt(second.value) + BigInt(1), span);
  return top.ok ? randrangeOf(state, span, { start: first.value, stop: top.value, step: 1 }) : top;
}

/** `randrange(stop)`, `randrange(start, stop)` or `randrange(start, stop, step)`, with CPython 3.12's rules. */
export function randrangeCall(state: RandomState, args: readonly Value[], span: Span): RandomCall {
  const start = indexArg(args[0], span);
  if (!start.ok) {
    return start;
  }
  if (args.length === 1) {
    return start.value > 0
      ? randrangeOf(state, span, { start: 0, stop: start.value, step: 1 })
      : fail(errorAt('ValueError', 'empty range for randrange()', span));
  }
  const stop = indexArg(args[1], span);
  const step = args.length === 3 ? indexArg(args[2], span) : ok(1);
  if (!stop.ok) {
    return stop;
  }
  return step.ok
    ? randrangeOf(state, span, { start: start.value, stop: stop.value, step: step.value })
    : step;
}

/** `floor(a / b)` for integers, which Python's `//` is (LANGUAGE.md section 3). */
function floorDivide(a: bigint, b: bigint): bigint {
  const quotient = a / b;
  const rounds = a % b !== BigInt(0) && a < BigInt(0) !== b < BigInt(0);
  return rounds ? quotient - BigInt(1) : quotient;
}

/** CPython's randrange: the count of values in the range, then one uniform pick from them, as `start + step * pick`. */
function randrangeOf(state: RandomState, span: Span, { start, stop, step }: Bounds): RandomCall {
  const width = BigInt(stop) - BigInt(start);
  if (step === 0) {
    return fail(errorAt('ValueError', 'zero step for randrange()', span));
  }
  const count = step === 1 ? width : countWithStep(width, BigInt(step));
  if (count <= BigInt(0)) {
    const message = `empty range in randrange(${start}, ${stop}${step === 1 ? '' : `, ${step}`})`;
    return fail(errorAt('ValueError', message, span));
  }
  if (count > MAX_SAFE) {
    return fail(errorAt('OverflowError', 'the random range is larger than PyBot integers', span));
  }
  const drawn = randbelow(state, Number(count));
  const result = safeInt(BigInt(start) + BigInt(step) * BigInt(drawn.value), span);
  return result.ok
    ? ok({ value: intValue(result.value), state: drawn.state, draws: drawn.draws })
    : result;
}

function countWithStep(width: bigint, step: bigint): bigint {
  return step > BigInt(0)
    ? floorDivide(width + step - BigInt(1), step)
    : floorDivide(width + step + BigInt(1), step);
}

/** `choice(seq)`: `seq[_randbelow(len(seq))]` for a list, tuple, str or range (LANGUAGE.md section 6). */
export function choiceCall(state: RandomState, [seq]: readonly Value[], span: Span): RandomCall {
  const length = lengthOf(seq);
  if (length === undefined) {
    return fail(
      errorAt('TypeError', `choice needs a list, tuple, str or range, not ${typeName(seq)}`, span)
    );
  }
  if (length === 0) {
    return fail(errorAt('IndexError', 'Cannot choose from an empty sequence', span));
  }
  const drawn = randbelow(state, length);
  const picked = getItem(seq, intValue(drawn.value), span);
  return picked.ok ? ok({ value: picked.value, state: drawn.state, draws: drawn.draws }) : picked;
}
