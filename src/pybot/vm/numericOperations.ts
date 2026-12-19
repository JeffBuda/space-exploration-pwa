import type { BinaryOperator, Span } from '../ast/nodes';
import { floorDivideFloat, floorDivideInt, moduloFloat, moduloInt, powerInt } from './arithmetic';
import { errorAt } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { floatValue, intValue, isIntInRange, type Numeric, type Value } from './values';

type NumericOperation = (left: Numeric, right: Numeric, span: Span) => Outcome<Value>;

function intOverflow(span: Span): Outcome<never> {
  return fail(
    errorAt('OverflowError', 'integer result is outside the PyBot range of +/-(2^53 - 1)', span)
  );
}

/** An int result is legal only inside +/-(2^53 - 1) (PB-045): integers are checked doubles. */
export function intResult(result: number, span: Span): Outcome<Value> {
  return isIntInRange(result) ? ok(intValue(result)) : intOverflow(span);
}

/** `+ - *`: an int stays an int and is range-checked, and any float operand makes a float. */
function exact(compute: (x: number, y: number) => number): NumericOperation {
  return (left, right, span) => {
    const result = compute(left.value, right.value);
    return left.isFloat || right.isFloat ? ok(floatValue(result)) : intResult(result, span);
  };
}

type DivisionKind = 'Div' | 'FloorDiv' | 'Mod';

/** CPython 3.12's text for a zero divisor: the int wording and the float wording of each operator. */
const ZERO_DIVISOR_MESSAGES: Readonly<
  Record<DivisionKind, { readonly int: string; readonly float: string }>
> = Object.freeze({
  Div: { int: 'division by zero', float: 'float division by zero' },
  FloorDiv: { int: 'integer division or modulo by zero', float: 'float floor division by zero' },
  Mod: { int: 'integer modulo by zero', float: 'float modulo' },
});

function zeroDivisor(kind: DivisionKind, isFloat: boolean, span: Span): Outcome<never> {
  const messages = ZERO_DIVISOR_MESSAGES[kind];
  return fail(errorAt('ZeroDivisionError', isFloat ? messages.float : messages.int, span));
}

function division(
  kind: 'FloorDiv' | 'Mod',
  ints: (x: number, y: number) => number,
  floats: (x: number, y: number) => number
): NumericOperation {
  return (left, right, span) => {
    const isFloat = left.isFloat || right.isFloat;
    if (right.value === 0) {
      return zeroDivisor(kind, isFloat, span);
    }
    return ok(
      isFloat
        ? floatValue(floats(left.value, right.value))
        : intValue(ints(left.value, right.value))
    );
  };
}

/** True division always gives a float, so `4 / 2` is `2.0` (LANGUAGE.md section 3). */
function trueDivision(left: Numeric, right: Numeric, span: Span): Outcome<Value> {
  return right.value === 0
    ? zeroDivisor('Div', left.isFloat || right.isFloat, span)
    : ok(floatValue(left.value / right.value));
}

/**
 * `**` is an exact int for an int base and an exponent of 0 or more. Everything else would need `Math.pow`, which
 * browsers may disagree on in the last bit, so it is refused (PB-138).
 */
function power(left: Numeric, right: Numeric, span: Span): Outcome<Value> {
  if (left.isFloat || right.isFloat || right.value < 0) {
    return fail(
      errorAt(
        'NotYetSupported',
        'PyBot runs ** only on whole numbers with an exponent of 0 or more; use math.sqrt, or multiply the number by itself',
        span
      )
    );
  }
  const result = powerInt(left.value, right.value);
  return result === undefined ? intOverflow(span) : ok(intValue(result));
}

/** The operators PyBot runs on two numbers (a bool counts as its int). Any other operator is not run yet. */
export const NUMERIC_OPERATIONS: Partial<Readonly<Record<BinaryOperator, NumericOperation>>> =
  Object.freeze({
    Add: exact((x, y) => x + y),
    Sub: exact((x, y) => x - y),
    Mult: exact((x, y) => x * y),
    Div: trueDivision,
    FloorDiv: division('FloorDiv', floorDivideInt, floorDivideFloat),
    Mod: division('Mod', moduloInt, moduloFloat),
    Pow: power,
  });
