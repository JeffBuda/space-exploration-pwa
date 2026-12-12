import { describe, expect, it } from 'vitest';
import { wavePath, waveAt, type WaveShape } from './waveform';

const carrier: WaveShape = { cycles: 3, periodMs: 500, amplitude: 0.8 };
const flat: WaveShape = { ...carrier, amplitude: 0 };

describe('waveAt', () => {
  it('stays inside -1..1', () => {
    for (let x = 0; x <= 1; x += 0.05) {
      expect(Math.abs(waveAt(carrier, x, 1234))).toBeLessThanOrEqual(1);
    }
  });

  it('a flat wave only wobbles slightly, while a carrier swings widely', () => {
    const swing = (shape: WaveShape) => {
      const values = Array.from({ length: 50 }, (_, i) => waveAt(shape, i / 50, 100));
      return Math.max(...values) - Math.min(...values);
    };
    expect(swing(flat)).toBeLessThan(0.2);
    expect(swing(carrier)).toBeGreaterThan(1);
  });

  it('scrolls over time', () => {
    expect(waveAt(carrier, 0.3, 0)).not.toBeCloseTo(waveAt(carrier, 0.3, 125));
  });
});

describe('wavePath', () => {
  it('is one move followed by line segments across the width', () => {
    const path = wavePath(carrier, 0, 360, 140);
    expect(path.startsWith('M0.0 ')).toBe(true);
    expect(path.match(/L/g)).toHaveLength(96);
    expect(path).toContain('L360.0 ');
  });
});
