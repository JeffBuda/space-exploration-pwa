import { describe, expect, it } from 'vitest';
import { formatDisplayNumber, formatWholeNumber, formatWholeNumberCeil } from './formatNumber';

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

describe('formatWholeNumber', () => {
  it('never shows a fraction: fractional credits floor', () => {
    expect(formatWholeNumber(12.9)).toBe('12');
    expect(formatWholeNumber(0.99)).toBe('0');
    expect(formatWholeNumber(-1.2)).toBe('-2');
  });

  it('groups thousands using the locale', () => {
    const shown = formatWholeNumber(1_234_567.8);
    expect(shown).toBe(new Intl.NumberFormat(undefined).format(1_234_567));
    expect(shown.replace(/[^\d]/g, '')).toBe('1234567');
    expect(group('1234567')).toBe('1,234,567');
  });

  it('reads a non-finite value as 0', () => {
    expect(formatWholeNumber(Number.NaN)).toBe('0');
    expect(formatWholeNumber(Number.POSITIVE_INFINITY)).toBe('0');
  });
});

describe('formatWholeNumberCeil', () => {
  it('rounds a need up so it never promises that less would do', () => {
    expect(formatWholeNumberCeil(6.976)).toBe('7');
    expect(formatWholeNumberCeil(5.0000000000001)).toBe('5');
    expect(formatWholeNumberCeil(-3)).toBe('0');
  });

  it('groups thousands', () => {
    expect(formatWholeNumberCeil(1000.2)).toBe(new Intl.NumberFormat(undefined).format(1001));
  });
});

describe('formatDisplayNumber', () => {
  it('keeps the requested decimals with a locale decimal separator', () => {
    const shown = formatDisplayNumber(12.34, { maximumFractionDigits: 1 });
    expect(shown).toBe(
      new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(12.34)
    );
    expect(shown.replace(/[^\d]/g, '')).toBe('123');
  });

  it('reads a non-finite value as 0', () => {
    expect(formatDisplayNumber(Number.NaN, { maximumFractionDigits: 1 })).toBe(
      new Intl.NumberFormat(undefined, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(0)
    );
  });
});

describe('formatDisplayNumber repeat calls', () => {
  it('shows the same text every time, including after the memo of earlier numbers fills up', () => {
    const plain = (value: number) => new Intl.NumberFormat(undefined).format(value);
    const first = formatWholeNumber(1234);
    Array.from({ length: 2100 }, (_, index) => index).forEach((value) => {
      expect(formatWholeNumber(value)).toBe(plain(value));
    });
    expect(formatWholeNumber(1234)).toBe(first);
    expect(first).toBe(plain(1234));
  });

  it('keeps two option sets for the same number apart', () => {
    const whole = formatDisplayNumber(1.5);
    const tenths = formatDisplayNumber(1.5, { maximumFractionDigits: 1 });
    expect(whole).toBe(new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(1.5));
    expect(tenths).toBe(new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(1.5));
    expect(whole).not.toBe(tenths);
  });
});
