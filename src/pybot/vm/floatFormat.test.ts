import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { formatFloat } from './floatFormat';

/**
 * Charter S2-2 (L1 and L3, LANGUAGE.md section 3, TESTING.md matrix row "Float printing"): `str(float)` is CPython's
 * `repr(float)`. Behaviours: the shortest digits that read back as the same double; fixed layout when the decimal
 * point sits in (-4, 16], otherwise exponent layout `d.ddde+XX` with at least two exponent digits; a float that is a
 * whole number keeps `.0`; `-0.0`, `inf`, `-inf` and `nan` have Python's spellings.
 * Property: the text reads back as the same double and has one of the two Python layouts.
 * Hostile: the thresholds 1e15, 1e16, 1e-4 and 1e-5, the smallest and largest doubles, 2^53 and its neighbours.
 * Oracle: CPython 3.12 `repr` (the table was printed by `python3.12`; the golden corpus pins hundreds more).
 */

const TABLE: readonly (readonly [number, string])[] = [
  [0.0, '0.0'],
  [-0, '-0.0'],
  [1.0, '1.0'],
  [-1.0, '-1.0'],
  [0.5, '0.5'],
  [0.1, '0.1'],
  [0.2, '0.2'],
  [0.1 + 0.2, '0.30000000000000004'],
  [1 / 3, '0.3333333333333333'],
  [2 / 3, '0.6666666666666666'],
  [10 / 3, '3.3333333333333335'],
  [100.0, '100.0'],
  [123.456, '123.456'],
  [1000000000000000.0, '1000000000000000.0'],
  [1e16, '1e+16'],
  [9999999999999998.0, '9999999999999998.0'],
  [1e17, '1e+17'],
  [1.2345678901234568e17, '1.2345678901234568e+17'],
  [1.5e16, '1.5e+16'],
  [1e22, '1e+22'],
  [1e21, '1e+21'],
  [1e23, '1e+23'],
  [1.7976931348623157e308, '1.7976931348623157e+308'],
  [5e-324, '5e-324'],
  [2.2250738585072014e-308, '2.2250738585072014e-308'],
  [0.0001, '0.0001'],
  [1e-5, '1e-05'],
  [0.0001234, '0.0001234'],
  [0.00001234, '1.234e-05'],
  [1.5e-7, '1.5e-07'],
  [1e-7, '1e-07'],
  [1e-10, '1e-10'],
  [123e-20, '1.23e-18'],
  [1e100, '1e+100'],
  [1.2345e100, '1.2345e+100'],
  [4.35, '4.35'],
  [4.349999999999999, '4.349999999999999'],
  [2.675, '2.675'],
  [1.25, '1.25'],
  [3.14159, '3.14159'],
  [2.718281828459045, '2.718281828459045'],
  [1e300, '1e+300'],
  [12345.6789, '12345.6789'],
  [9007199254740991.0, '9007199254740991.0'],
  [9007199254740992.0, '9007199254740992.0'],
  [4503599627370496.0, '4503599627370496.0'],
  [1e-300, '1e-300'],
  [0.000123, '0.000123'],
  [100000000000000.0, '100000000000000.0'],
  [1234567890123456.0, '1234567890123456.0'],
  [1.2345678901234568e16, '1.2345678901234568e+16'],
  [1.1 * 1.1, '1.2100000000000002'],
  [255 / 256, '0.99609375'],
  [1e16 + 2, '1.0000000000000002e+16'],
  [8.5, '8.5'],
  [99.99, '99.99'],
  [0.07, '0.07'],
  [1.5e300, '1.5e+300'],
  [1e-6, '1e-06'],
  [5e-5, '5e-05'],
  [0.001, '0.001'],
  [123456.789e3, '123456789.0'],
  [-1.989032661366619e244, '-1.989032661366619e+244'],
  [7.761117632285041e178, '7.761117632285041e+178'],
  [3.980498358697587e-249, '3.980498358697587e-249'],
  [-1.5432835417340557e88, '-1.5432835417340557e+88'],
  [1.3647584518757569e-192, '1.3647584518757569e-192'],
  [-1.3701135617873088e-206, '-1.3701135617873088e-206'],
  [-1.7160537630466207e197, '-1.7160537630466207e+197'],
  [6.294675241195386e-44, '6.294675241195386e-44'],
  [1.0613447212142254e-202, '1.0613447212142254e-202'],
  [4.708325160387546e207, '4.708325160387546e+207'],
  [6.387016158513563e-12, '6.387016158513563e-12'],
  [-9.973130378568733e-246, '-9.973130378568733e-246'],
  [8.779753225680271e-236, '8.779753225680271e-236'],
  [-5.795503248498993e-228, '-5.795503248498993e-228'],
  [-5.988180159386011e243, '-5.988180159386011e+243'],
  [-1.306052388527796e-147, '-1.306052388527796e-147'],
  [-2.436117699484841e-206, '-2.436117699484841e-206'],
  [2.233386999150174e-232, '2.233386999150174e-232'],
  [-3.51527970626667e-203, '-3.51527970626667e-203'],
  [1.5987381841032883e-247, '1.5987381841032883e-247'],
];

describe('float text (CPython repr table)', () => {
  it.each(TABLE)('%s prints as %s', (value, text) => {
    expect(formatFloat(value)).toBe(text);
  });
});

describe('float text for the special values', () => {
  it('spells infinity and nan the Python way', () => {
    expect(formatFloat(Number.POSITIVE_INFINITY)).toBe('inf');
    expect(formatFloat(Number.NEGATIVE_INFINITY)).toBe('-inf');
    expect(formatFloat(Number.NaN)).toBe('nan');
  });

  it('keeps the sign of zero', () => {
    expect(formatFloat(-0)).toBe('-0.0');
    expect(formatFloat(0)).toBe('0.0');
  });
});

describe('float text (property)', () => {
  const finite = fc.double({ noNaN: true, noDefaultInfinity: true });

  it('reads back as the same double', () => {
    fc.assert(
      fc.property(finite, (value) => {
        expect(Object.is(Number(formatFloat(value)), value)).toBe(true);
      })
    );
  });

  it('has one of the two Python layouts: fixed with a point, or d[.ddd]e+XX', () => {
    fc.assert(
      fc.property(finite, (value) => {
        expect(formatFloat(value)).toMatch(/^-?(\d+\.\d+|\d(\.\d+)?e[+-]\d{2,3})$/);
      })
    );
  });

  it('uses the exponent layout exactly when the magnitude is below 1e-4 or at least 1e16', () => {
    fc.assert(
      fc.property(finite, (value) => {
        const magnitude = Math.abs(value);
        const usesExponent = formatFloat(value).includes('e');
        expect(usesExponent).toBe(magnitude !== 0 && (magnitude < 1e-4 || magnitude >= 1e16));
      })
    );
  });
});
