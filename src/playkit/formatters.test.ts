/**
 * Deterministic formatters (SPK-004): output must not depend on the device.
 */

import { describe, expect, it } from 'vitest';
import { formatCount, formatCredits, formatDuration } from './formatters';

describe('formatCredits', () => {
  it('formats whole integers with comma grouping', () => {
    expect(formatCredits(0)).toBe('0 CR');
    expect(formatCredits(1000)).toBe('1,000 CR');
    expect(formatCredits(1234567)).toBe('1,234,567 CR');
    expect(formatCredits(5.9)).toBe('5 CR');
  });
});

describe('formatDuration', () => {
  it('shows seconds under a minute', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(45)).toBe('45s');
  });
  it('shows minutes and seconds above a minute', () => {
    expect(formatDuration(60)).toBe('1m');
    expect(formatDuration(120)).toBe('2m');
    expect(formatDuration(90)).toBe('1m 30s');
    expect(formatDuration(3661)).toBe('61m 1s');
  });
});

describe('formatCount', () => {
  it('groups with commas', () => {
    expect(formatCount(7)).toBe('7');
    expect(formatCount(1000)).toBe('1,000');
    expect(formatCount(1234567)).toBe('1,234,567');
  });
  it('formats negative values', () => {
    expect(formatCount(-5)).toBe('-5');
  });
});
