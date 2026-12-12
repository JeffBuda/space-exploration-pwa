import { describe, it, expect } from 'vitest';
import { formatClock, formatRemainingTime } from './game';

describe('formatRemainingTime', () => {
  it('renders all four units when none are zero', () => {
    expect(formatRemainingTime(86_400 + 3_600 + 60 + 1)).toBe('1 day, 1 hour, 1 minute, 1 second');
    expect(formatRemainingTime(2 * 86_400 + 5 * 3_600 + 12 * 60 + 40)).toBe(
      '2 days, 5 hours, 12 minutes, 40 seconds'
    );
  });

  it('omits units that are zero', () => {
    expect(formatRemainingTime(2 * 86_400 + 40)).toBe('2 days, 40 seconds');
    expect(formatRemainingTime(3_600)).toBe('1 hour');
    expect(formatRemainingTime(5 * 3_600 + 30)).toBe('5 hours, 30 seconds');
    expect(formatRemainingTime(90)).toBe('1 minute, 30 seconds');
    expect(formatRemainingTime(60)).toBe('1 minute');
  });

  it('uses singular for a count of one and plural otherwise', () => {
    expect(formatRemainingTime(1)).toBe('1 second');
    expect(formatRemainingTime(2)).toBe('2 seconds');
  });

  it('floors fractional input and never shows fractional units', () => {
    expect(formatRemainingTime(61.9)).toBe('1 minute, 1 second');
    expect(formatRemainingTime(0.99)).toBe('0 seconds');
  });

  it('renders 0 seconds for zero and negative input', () => {
    expect(formatRemainingTime(0)).toBe('0 seconds');
    expect(formatRemainingTime(-15)).toBe('0 seconds');
  });
});

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [-5, '0:00'],
    [0.2, '0:01'],
    [9, '0:09'],
    [75, '1:15'],
    [3599, '59:59'],
    [3600, '1:00:00'],
    [3725, '1:02:05'],
  ])('formats %s s as %s', (seconds, text) => {
    expect(formatClock(seconds)).toBe(text);
  });
});
