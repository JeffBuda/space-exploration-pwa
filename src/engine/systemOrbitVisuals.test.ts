import { describe, expect, it } from 'vitest';
import { getOrbitBodyVisuals, getOrbitStarfield } from './systemOrbitVisuals';

describe('getOrbitBodyVisuals', () => {
  it('is deterministic for the same seed + body and varies across bodies', () => {
    const spec = getOrbitBodyVisuals('seed-a', 'p1', false);
    expect(getOrbitBodyVisuals('seed-a', 'p1', false)).toEqual(spec);
    expect(getOrbitBodyVisuals('seed-b', 'p1', false)).not.toEqual(spec);
    expect(getOrbitBodyVisuals('seed-a', 'p1', true).palette).not.toBeUndefined();
  });

  it('gives moons no rings and planets at most three tilted rings', () => {
    for (let i = 0; i < 200; i++) {
      const moon = getOrbitBodyVisuals('seed-a', `m-${i}`, true);
      expect(moon.ringCount).toBe(0);
      expect(moon.ringTiltRad).toBe(0);
      const planet = getOrbitBodyVisuals('seed-a', `p-${i}`, false);
      expect(planet.ringCount).toBeGreaterThanOrEqual(0);
      expect(planet.ringCount).toBeLessThanOrEqual(3);
      if (planet.ringCount > 0) {
        expect(Math.abs(planet.ringTiltRad)).toBeLessThanOrEqual((34 * Math.PI) / 180 + 1e-9);
      }
      expect(Math.abs(planet.rotationRad)).toBeLessThanOrEqual(0.45);
    }
  });

  it('matches the surface pattern to the palette style for every body', () => {
    const styles = new Set<string>();
    for (let i = 0; i < 300; i++) {
      for (const isMoon of [false, true]) {
        const spec = getOrbitBodyVisuals(`seed-${i % 3}`, `b-${i}`, isMoon);
        styles.add(spec.palette.style);
        if (spec.palette.style === 'bands') {
          expect(spec.bands.length).toBeGreaterThanOrEqual(6);
          expect(spec.bands.length).toBeLessThanOrEqual(10);
          expect(spec.bands.every((b, j) => b.tone === j % 2 && b.height > 0)).toBe(true);
        } else {
          expect(spec.bands).toEqual([]);
          expect(spec.markings.length).toBeGreaterThan(0);
        }
        if (spec.palette.style === 'terran') {
          expect(spec.markings.some((m) => m.kind === 'patch')).toBe(true);
          expect(spec.markings.some((m) => m.kind === 'swirl')).toBe(true);
        }
        if (spec.palette.style === 'crater') {
          expect(spec.markings.some((m) => m.kind === 'crater')).toBe(true);
        }
        if (spec.palette.style === 'marble') {
          expect(spec.markings.some((m) => m.kind === 'vein')).toBe(true);
          expect(spec.markings.some((m) => m.kind === 'crater')).toBe(false);
        }
        for (const m of spec.markings) {
          expect(Math.abs(m.x)).toBeLessThanOrEqual(0.7);
          expect(Math.abs(m.y)).toBeLessThanOrEqual(0.8);
          expect(m.rx).toBeGreaterThan(0);
          expect(m.ry).toBeGreaterThan(0);
        }
      }
    }
    expect(styles).toEqual(new Set(['bands', 'terran', 'marble', 'crater']));
  });

  it('uses a variety of palettes across bodies', () => {
    const bases = new Set<string>();
    for (let i = 0; i < 100; i++)
      bases.add(getOrbitBodyVisuals('seed-a', `p-${i}`, false).palette.base);
    expect(bases.size).toBeGreaterThan(3);
  });
});

describe('getOrbitStarfield', () => {
  it('is deterministic, bounded to the viewport, and varies by system', () => {
    const field = getOrbitStarfield('seed-a', 'alpher', 390, 440);
    expect(field).toEqual(getOrbitStarfield('seed-a', 'alpher', 390, 440));
    expect(field).not.toEqual(getOrbitStarfield('seed-a', 'sol', 390, 440));
    expect(field.length).toBe(72);
    for (const p of field) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(390);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(440);
      expect(p.radius).toBeGreaterThan(0);
      expect(p.opacity).toBeGreaterThanOrEqual(0.12);
      expect(p.opacity).toBeLessThanOrEqual(0.65);
    }
  });

  it('honours an explicit count', () => {
    expect(getOrbitStarfield('s', 'x', 100, 100, 5)).toHaveLength(5);
    expect(getOrbitStarfield('s', 'x', 100, 100, 0)).toEqual([]);
  });
});
