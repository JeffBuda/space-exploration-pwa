import { describe, expect, it } from 'vitest';
import { BACKDROP_RINGS_LY, buildSectorBackdrop } from './sectorBackdrop';

describe('buildSectorBackdrop', () => {
  it('is a pure function of the seed', () => {
    expect(buildSectorBackdrop('seed-a')).toEqual(buildSectorBackdrop('seed-a'));
    expect(buildSectorBackdrop('seed-a').clouds).not.toEqual(buildSectorBackdrop('seed-b').clouds);
  });

  it('centres the compass on Sol with evenly spaced rings and a spoke every 10 degrees', () => {
    const backdrop = buildSectorBackdrop('seed-a');
    expect(backdrop.ringsLY).toEqual(BACKDROP_RINGS_LY);
    expect(backdrop.reachLY).toBe(Math.max(...BACKDROP_RINGS_LY));
    expect(backdrop.spokeAngles).toHaveLength(36);
    expect(backdrop.ringsLY.slice(0, 3)).toEqual([5, 10, 15]);
    const steps = backdrop.spokeAngles.slice(1).map((a, i) => a - backdrop.spokeAngles[i]);
    for (const step of steps) expect(step).toBeCloseTo(Math.PI / 18, 6);
  });

  it('keeps every cloud and speck inside the sector and at legible, faint strengths', () => {
    const { clouds, specks } = buildSectorBackdrop('seed-a');
    expect(clouds.length).toBeGreaterThan(20);
    expect(specks.length).toBeGreaterThan(100);
    for (const point of [...clouds, ...specks]) {
      expect(Math.hypot(point.x, point.y)).toBeLessThanOrEqual(110.0001);
      expect(point.opacity).toBeGreaterThan(0);
      expect(point.opacity).toBeLessThan(0.7);
    }
    expect(new Set(clouds.map((c) => c.tint)).size).toBeGreaterThan(1);
  });
});
