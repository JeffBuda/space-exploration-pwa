/**
 * Number kernels: plain `number` in, plain `number` out, with CPython's rules for `//`, `%` and `**`. They know
 * nothing about values, tags or faults; the callers check zero divisors and the int range (PB-045).
 */

/**
 * Python's `//` on two ints: rounds toward minus infinity. `y` is not 0. Exact, because `x - remainder` divides by
 * `y`. Adding 0 turns a -0 quotient into 0, since an int has no negative zero.
 */
export function floorDivideInt(x: number, y: number): number {
  const remainder = x % y;
  const quotient = (x - remainder) / y;
  return (differsInSign(remainder, y) ? quotient - 1 : quotient) + 0;
}

/** Python's `%` on two ints: zero, or the sign of `y`. `y` is not 0. Adding 0 turns a -0 remainder into 0. */
export function moduloInt(x: number, y: number): number {
  const remainder = x % y;
  return (differsInSign(remainder, y) ? remainder + y : remainder) + 0;
}

/** True when a nonzero C-style remainder sits on the other side of zero from the divisor. */
function differsInSign(remainder: number, divisor: number): boolean {
  return remainder !== 0 && remainder < 0 !== divisor < 0;
}

/**
 * Python's `//` on two floats, ported from CPython's `float_floor_div`: the quotient is snapped to the nearest whole
 * number, and a zero keeps the sign it would have. `y` is not 0.
 */
export function floorDivideFloat(x: number, y: number): number {
  const remainder = x % y;
  const quotient = (x - remainder) / y;
  const div = differsInSign(remainder, y) ? quotient - 1 : quotient;
  if (div === 0) {
    return copySign(0, x / y);
  }
  const floor = Math.floor(div);
  return div - floor > 0.5 ? floor + 1 : floor;
}

/** Python's `%` on two floats, ported from CPython's `float_rem`: zero or the sign of `y`. `y` is not 0. */
export function moduloFloat(x: number, y: number): number {
  const remainder = x % y;
  if (remainder === 0) {
    return copySign(0, y);
  }
  return differsInSign(remainder, y) ? remainder + y : remainder;
}

/** C's `copysign` for the values that matter here: -0 counts as negative, which `value < 0` would miss. */
function copySign(magnitude: number, sign: number): number {
  const negative = sign < 0 || Object.is(sign, -0);
  return negative ? -Math.abs(magnitude) : Math.abs(magnitude);
}

/**
 * `base ** exponent` for ints with `exponent >= 0`, by repeated squaring so a huge exponent of 0, 1 or -1 costs
 * about 53 steps. Returns undefined as soon as a step leaves +/-(2^53 - 1): for any other base that step is also
 * a factor of the result, so the whole result is out of range too.
 */
export function powerInt(base: number, exponent: number): number | undefined {
  if (exponent === 0) {
    return 1;
  }
  const half = powerInt(base, Math.floor(exponent / 2));
  if (half === undefined || !Number.isSafeInteger(half * half)) {
    return undefined;
  }
  const result = exponent % 2 === 1 ? half * half * base : half * half;
  return Number.isSafeInteger(result) ? result : undefined;
}
