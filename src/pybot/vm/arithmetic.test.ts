import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { floorDivideFloat, floorDivideInt, moduloFloat, moduloInt, powerInt } from './arithmetic';

/**
 * Charter S2-2 (L1 and L3, LANGUAGE.md section 3, PB-045, PB-138): the number kernels give CPython's answers.
 * Behaviours: int `//` rounds toward minus infinity and int `%` takes the divisor's sign; the float forms do the same,
 * with CPython's signed zeros and its handling of infinity and nan; int `**` is exact and answers undefined the moment
 * the result leaves +/-(2^53 - 1).
 * Property: a == (a // b) * b + a % b for every safe int pair, checked in BigInt; the remainder is zero or has the
 * divisor's sign and is smaller than it; powerInt agrees with BigInt power on a small grid.
 * Hostile: the largest safe int against 1, -1, 2 and itself; infinities and nan as either operand; zero with a sign.
 * Oracle: CPython 3.12 output (the tables were printed by `python3.12`, never worked out by hand).
 */

const MAX = Number.MAX_SAFE_INTEGER;

const INT_PAIRS: readonly (readonly [number, number, number, number])[] = [
  [-7, -4, 1, -3],
  [-7, -3, 2, -1],
  [-7, -1, 7, 0],
  [-7, 1, -7, 0],
  [-7, 3, -3, 2],
  [-7, 4, -2, 1],
  [-6, -4, 1, -2],
  [-6, -3, 2, 0],
  [-6, -1, 6, 0],
  [-6, 1, -6, 0],
  [-6, 3, -2, 0],
  [-6, 4, -2, 2],
  [-1, -4, 0, -1],
  [-1, -3, 0, -1],
  [-1, -1, 1, 0],
  [-1, 1, -1, 0],
  [-1, 3, -1, 2],
  [-1, 4, -1, 3],
  [0, -4, 0, 0],
  [0, -3, 0, 0],
  [0, -1, 0, 0],
  [0, 1, 0, 0],
  [0, 3, 0, 0],
  [0, 4, 0, 0],
  [1, -4, -1, -3],
  [1, -3, -1, -2],
  [1, -1, -1, 0],
  [1, 1, 1, 0],
  [1, 3, 0, 1],
  [1, 4, 0, 1],
  [6, -4, -2, -2],
  [6, -3, -2, 0],
  [6, -1, -6, 0],
  [6, 1, 6, 0],
  [6, 3, 2, 0],
  [6, 4, 1, 2],
  [7, -4, -2, -1],
  [7, -3, -3, -2],
  [7, -1, -7, 0],
  [7, 1, 7, 0],
  [7, 3, 2, 1],
  [7, 4, 1, 3],
  [9007199254740991, 2, 4503599627370495, 1],
  [-9007199254740991, 2, -4503599627370496, 1],
  [9007199254740991, -1, -9007199254740991, 0],
  [-9007199254740991, -1, 9007199254740991, 0],
  [9007199254740991, 9007199254740991, 1, 0],
  [-9007199254740991, 9007199254740991, -1, 0],
  [9007199254740991, -9007199254740991, -1, 0],
  [1, 9007199254740991, 0, 1],
  [-1, 9007199254740991, -1, 9007199254740990],
  [1, -9007199254740991, -1, -9007199254740990],
  [9007199254740990, 3, 3002399751580330, 0],
];

const INF = Number.POSITIVE_INFINITY;
const NINF = Number.NEGATIVE_INFINITY;
const NAN = Number.NaN;

const FLOAT_PAIRS: readonly (readonly [number, number, number, number])[] = [
  [7.5, 2.0, 3.0, 1.5],
  [-7.5, 2.0, -4.0, 0.5],
  [7.5, -2.0, -4.0, -0.5],
  [-7.5, -2.0, 3.0, -1.5],
  [0.0, 5.0, 0.0, 0.0],
  [-0, 5.0, -0, 0.0],
  [0.0, -5.0, -0, -0],
  [-0, -5.0, 0.0, -0],
  [5.0, 5.0, 1.0, 0.0],
  [5.0, -5.0, -1.0, -0],
  [-5.0, 5.0, -1.0, 0.0],
  [1.0, 0.1, 9.0, 0.09999999999999995],
  [0.3, 0.1, 2.0, 0.09999999999999998],
  [1e300, 3.0, 3.3333333333333335e299, 0.0],
  [-1e300, 3.0, -3.3333333333333335e299, 0.0],
  [5.5, INF, 0.0, 5.5],
  [-5.5, INF, -1.0, INF],
  [5.5, NINF, -1.0, NINF],
  [-5.5, NINF, 0.0, -5.5],
  [INF, 2.0, NAN, NAN],
  [NINF, 2.0, NAN, NAN],
  [NAN, 2.0, NAN, NAN],
  [2.0, NAN, NAN, NAN],
  [0.5, 0.25, 2.0, 0.0],
  [1e-300, 1e300, 0.0, 1e-300],
  [-1e-300, 1e300, -1.0, 1e300],
  [10.0, 4.0, 2.0, 2.0],
  [7.0, -2.0, -4.0, -1.0],
  [9.088100006482704e16, 28.773784883680655, 3158465263857975.0, 7.82699596662507],
  [8.837837386027936e16, 29.410365260862914, 3005007692913170.0, 24.13424754932384],
  [-1.207795971191621e18, -290.05444040058853, 4164031998694994.0, -146.36790415218854],
];

const POWERS: readonly (readonly [number, number, number | undefined])[] = [
  [2, 10, 1024],
  [2, 52, 4503599627370496],
  [2, 53, undefined],
  [-2, 52, 4503599627370496],
  [-2, 53, undefined],
  [3, 33, 5559060566555523],
  [3, 34, undefined],
  [0, 0, 1],
  [0, 5, 0],
  [1, 9007199254740991, 1],
  [-1, 9007199254740991, -1],
  [-1, 9007199254740990, 1],
  [7, 0, 1],
  [10, 15, 1000000000000000],
  [10, 16, undefined],
  [-3, 3, -27],
  [94906265, 2, 9007199136250225],
  [94906266, 2, undefined],
  [2, 1, 2],
  [5, 1, 5],
  [-5, 1, -5],
  [-1, 0, 1],
  [9007199254740991, 1, 9007199254740991],
  [9007199254740991, 2, undefined],
  [-9007199254740991, 1, -9007199254740991],
  [-9007199254740991, 3, undefined],
  [9007199254740991, 0, 1],
];

describe('integer floor division and modulo (CPython table)', () => {
  it.each(INT_PAIRS.map(([x, y, quotient, remainder]) => ({ x, y, quotient, remainder })))(
    '$x // $y is $quotient and $x % $y is $remainder',
    ({ x, y, quotient, remainder }) => {
      expect(floorDivideInt(x, y)).toBe(quotient);
      expect(moduloInt(x, y)).toBe(remainder);
    }
  );

  it('never returns a negative zero, because an int has no signed zero', () => {
    expect(Object.is(floorDivideInt(0, -3), 0)).toBe(true);
    expect(Object.is(moduloInt(-6, 3), 0)).toBe(true);
    expect(Object.is(moduloInt(6, -3), 0)).toBe(true);
  });
});

describe('integer floor division and modulo (property)', () => {
  const safeInt = fc.integer({ min: -MAX, max: MAX });
  const nonZero = safeInt.filter((value) => value !== 0);

  it('satisfies a == (a // b) * b + a % b exactly, checked in BigInt', () => {
    fc.assert(
      fc.property(safeInt, nonZero, (x, y) => {
        const total = BigInt(floorDivideInt(x, y)) * BigInt(y) + BigInt(moduloInt(x, y));
        expect(total).toBe(BigInt(x));
      })
    );
  });

  it('keeps the remainder zero or on the divisor side, and smaller than the divisor', () => {
    fc.assert(
      fc.property(safeInt, nonZero, (x, y) => {
        const remainder = moduloInt(x, y);
        expect(remainder === 0 || remainder < 0 === y < 0).toBe(true);
        expect(Math.abs(remainder)).toBeLessThan(Math.abs(y));
      })
    );
  });
});

describe('float floor division and modulo (CPython table)', () => {
  it.each(FLOAT_PAIRS.map(([x, y, quotient, remainder]) => ({ x, y, quotient, remainder })))(
    '$x // $y is $quotient and $x % $y is $remainder',
    ({ x, y, quotient, remainder }) => {
      expect(floorDivideFloat(x, y)).toBe(quotient);
      expect(moduloFloat(x, y)).toBe(remainder);
    }
  );

  it('keeps a finite remainder on the divisor side and within the divisor', () => {
    const finite = fc.double({ noNaN: true, noDefaultInfinity: true });
    fc.assert(
      fc.property(finite, finite, (x, y) => {
        fc.pre(y !== 0);
        const remainder = moduloFloat(x, y);
        expect(remainder === 0 || remainder < 0 === y < 0).toBe(true);
        expect(Math.abs(remainder)).toBeLessThanOrEqual(Math.abs(y));
      })
    );
  });
});

describe('exact integer power', () => {
  it.each(POWERS)(
    '%d ** %d is %s (undefined means outside +/-(2^53 - 1))',
    (base, exponent, expected) => {
      expect(powerInt(base, exponent)).toBe(expected);
    }
  );

  it('agrees with BigInt power on a grid of small bases and exponents', () => {
    const bases = fc.integer({ min: -40, max: 40 });
    const exponents = fc.integer({ min: 0, max: 40 });
    fc.assert(
      fc.property(bases, exponents, (base, exponent) => {
        const exact = BigInt(base) ** BigInt(exponent);
        const answer = powerInt(base, exponent);
        const fits = exact <= BigInt(MAX) && exact >= -BigInt(MAX);
        expect(answer === undefined).toBe(!fits);
        if (answer !== undefined) {
          expect(BigInt(answer)).toBe(exact);
        }
      })
    );
  });

  it('answers a huge exponent of 0, 1 and -1 without looping that many times', () => {
    expect(powerInt(1, MAX)).toBe(1);
    expect(powerInt(0, MAX)).toBe(0);
    expect(powerInt(-1, MAX - 1)).toBe(1);
  });
});
