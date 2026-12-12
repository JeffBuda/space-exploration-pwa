/**
 * Local time context for greetings: the hour buckets use the browser's local hour (never
 * UTC), and a missing or invalid time zone falls back to `null` instead of throwing.
 */
import { describe, expect, it } from 'vitest';
import { checkPersona } from '@/starbot/persona';
import { getLocalTimeContext, timeAwareGreeting, type TimeOfDay } from './localTime';

/** A local-time Date at the given hour (`new Date(y, m, d, h)` is local in every zone). */
function atHour(hour: number): Date {
  return new Date(2026, 0, 2, hour);
}

describe('getLocalTimeContext', () => {
  it.each<[number, TimeOfDay]>([
    [0, 'night'],
    [4, 'night'],
    [5, 'morning'],
    [11, 'morning'],
    [12, 'afternoon'],
    [16, 'afternoon'],
    [17, 'evening'],
    [20, 'evening'],
    [21, 'night'],
    [23, 'night'],
  ])('hour %i is %s by local time', (hour, timeOfDay) => {
    const context = getLocalTimeContext(atHour(hour), 'Europe/London');
    expect(context.timeOfDay).toBe(timeOfDay);
    expect(context.now).toEqual(atHour(hour));
    expect(context.timeZone).toBe('Europe/London');
  });

  it('uses the browser time zone when none is injected', () => {
    const context = getLocalTimeContext(atHour(9));
    expect(context.timeZone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  });

  it.each([null, '', '   ', 'Not/AZone'])('falls back to no zone for %j', (timeZone) => {
    expect(getLocalTimeContext(atHour(9), timeZone).timeZone).toBeNull();
  });

  it('falls back to night for an invalid Date instead of throwing', () => {
    const context = getLocalTimeContext(new Date(Number.NaN), 'Europe/London');
    expect(context.timeOfDay).toBe('night');
    expect(context.timeZone).toBe('Europe/London');
  });
});

describe('timeAwareGreeting', () => {
  it.each<[number, string]>([
    [9, 'Good morning.'],
    [13, 'Good afternoon.'],
    [18, 'Good evening.'],
    [23, 'Good night.'],
  ])('hour %i greets with "%s"', (hour, phrase) => {
    const greeting = timeAwareGreeting(getLocalTimeContext(atHour(hour), 'Europe/London'));
    expect(greeting).toBe(phrase);
    expect(checkPersona(greeting)).toEqual([]);
  });
});
