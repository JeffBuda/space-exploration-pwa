import { describe, expect, it } from 'vitest';
import { formatSimTime } from './simTime';

describe('formatSimTime', () => {
  it('writes hours, minutes and seconds of game time', () => {
    expect(formatSimTime(0)).toBe('T+00:00:00');
    expect(formatSimTime(3_723_000)).toBe('T+01:02:03');
  });

  it('drops fractions of a second and never goes negative', () => {
    expect(formatSimTime(1_999)).toBe('T+00:00:01');
    expect(formatSimTime(-5_000)).toBe('T+00:00:00');
  });
});
