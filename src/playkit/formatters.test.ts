/** Locale-fixed formatters (SPK-004). */

import { describe, expect, it } from 'vitest';
import { formatCount, formatCredits, formatDuration } from './formatters';

describe('formatCount', () => {
  it('groups thousands with commas', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(999)).toBe('999');
    expect(formatCount(1000)).toBe('1,000');
    expect(formatCount(1234567.9)).toBe('1,234,567');
  });

  it('keeps the sign of a negative count', () => {
    expect(formatCount(-1234)).toBe('-1,234');
    expect(formatCount(-0.4)).toBe('0');
  });

  it('counts a non-finite input as zero', () => {
    expect(formatCount(Number.NaN)).toBe('0');
    expect(formatCount(Number.POSITIVE_INFINITY)).toBe('0');
  });

  it('never uses exponent notation', () => {
    expect(formatCount(1e21)).toBe('1,000,000,000,000,000,000,000');
  });
});

describe('formatCredits', () => {
  it('appends the CR unit', () => {
    expect(formatCredits(12500)).toBe('12,500 CR');
    expect(formatCredits(Number.NaN)).toBe('0 CR');
  });
});

describe('formatDuration', () => {
  it('formats seconds, minutes, and mixed', () => {
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(120)).toBe('2m');
    expect(formatDuration(125.9)).toBe('2m 5s');
  });

  it('clamps negative and non-finite input to zero', () => {
    expect(formatDuration(-5)).toBe('0s');
    expect(formatDuration(Number.NaN)).toBe('0s');
  });
});
