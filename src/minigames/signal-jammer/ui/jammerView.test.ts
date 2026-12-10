import { describe, expect, it } from 'vitest';
import { scopeShapeOf, waveToHz } from './jammerView';

describe('waveToHz', () => {
  it('shows the frequency in Hz and keeps the amplitude as a percent', () => {
    expect(waveToHz({ frequencyTenths: 32, amplitudePercent: 60 })).toEqual({
      frequencyHz: 3.2,
      amplitudePercent: 60,
    });
  });
});

describe('scopeShapeOf', () => {
  it('draws frequency as cycles across the scope and amplitude as the height', () => {
    expect(scopeShapeOf({ frequencyHz: 3, amplitudePercent: 60 })).toEqual({
      cycles: 3,
      periodMs: 1000 / 3,
      amplitude: 0.6,
    });
  });

  it('drifts every wave at the same speed, so only frequency changes the wavelength', () => {
    // The pattern is sin(2π·(cycles·x − t/periodMs)): its drift is one scope width per 1000 ms.
    const driftPerMs = ({ cycles, periodMs }: { cycles: number; periodMs: number }) =>
      1 / (cycles * periodMs);
    const slow = scopeShapeOf({ frequencyHz: 1, amplitudePercent: 50 });
    const fast = scopeShapeOf({ frequencyHz: 6, amplitudePercent: 50 });
    expect(driftPerMs(slow)).toBeCloseTo(1 / 1000);
    expect(driftPerMs(fast)).toBeCloseTo(1 / 1000);
  });

  it('draws no height for a flat jammer, whatever its settings', () => {
    expect(scopeShapeOf({ frequencyHz: 4, amplitudePercent: 80 }, false).amplitude).toBe(0);
  });
});
