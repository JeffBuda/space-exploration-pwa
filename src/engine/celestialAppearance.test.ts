import { describe, expect, it } from 'vitest';
import {
  describeBodyVisual,
  getBodyVisualSpec,
  getStarVisualSpec,
  MOON_VISUAL_PALETTES,
  PLANET_VISUAL_PALETTES,
} from './celestialAppearance';
import { getOrbitBodyVisuals } from './systemOrbitVisuals';
import { getStarSpectrum } from './systemOrbitLayout';

const HEX = /^#[0-9a-f]{6}$/;
const SEEDS = ['seed-a', 'storybook-sector-2026', 'another-seed'] as const;

describe('getBodyVisualSpec determinism', () => {
  it('returns an identical spec for the same seed + body across calls', () => {
    for (const kind of ['planet', 'moon'] as const) {
      const spec = getBodyVisualSpec('seed-a', { id: 'kepler-b', kind });
      expect(getBodyVisualSpec('seed-a', { id: 'kepler-b', kind })).toEqual(spec);
    }
  });

  it('varies with seed and body id over a sweep', () => {
    const specs = new Set<string>();
    for (const seed of SEEDS) {
      for (let i = 0; i < 40; i += 1) {
        specs.add(JSON.stringify(getBodyVisualSpec(seed, { id: `b-${i}`, kind: 'planet' })));
      }
    }
    expect(specs.size).toBeGreaterThan(50);
  });

  it('does not mutate a frozen body input and freezes the spec', () => {
    const body = Object.freeze({ id: 'frozen-b', kind: 'planet' as const });
    const spec = getBodyVisualSpec('seed-a', body);
    expect(body).toEqual({ id: 'frozen-b', kind: 'planet' });
    expect(Object.isFrozen(spec)).toBe(true);
    expect(Object.isFrozen(spec.bandsRgb)).toBe(true);
    expect(Object.isFrozen(spec.rings)).toBe(true);
  });
});

describe('getBodyVisualSpec bounds', () => {
  it('keeps every field inside its range across many bodies and seeds', () => {
    for (const seed of SEEDS) {
      for (let i = 0; i < 500; i += 1) {
        for (const kind of ['planet', 'moon'] as const) {
          const spec = getBodyVisualSpec(seed, { id: `body-${i}`, kind });
          expect(spec.primaryHex).toMatch(HEX);
          expect(spec.secondaryHex).toMatch(HEX);
          expect(spec.swirlHex).toMatch(HEX);
          expect(spec.ringHex).toMatch(HEX);
          expect(spec.ringSecondaryHex).toMatch(HEX);
          expect(spec.terrainHex).toMatch(HEX);
          expect(spec.skyHex).toMatch(HEX);
          expect(spec.bandsRgb).toHaveLength(5);
          if (kind === 'moon') {
            expect(spec.ringCount).toBe(0);
            expect(spec.rings).toEqual([]);
            expect(spec.ringTiltDeg).toBe(0);
            expect(spec.radiusScale).toBeGreaterThanOrEqual(0.75);
            expect(spec.radiusScale).toBeLessThanOrEqual(1.05);
            expect(spec.paletteId).toBeLessThan(MOON_VISUAL_PALETTES.length);
          } else {
            expect(spec.ringCount).toBeGreaterThanOrEqual(0);
            expect(spec.ringCount).toBeLessThanOrEqual(3);
            expect(spec.rings).toHaveLength(spec.ringCount);
            expect(Math.abs(spec.ringTiltDeg)).toBeLessThanOrEqual(34);
            expect(spec.radiusScale).toBeGreaterThanOrEqual(0.85);
            expect(spec.radiusScale).toBeLessThanOrEqual(1.25);
            expect(spec.paletteId).toBeLessThan(PLANET_VISUAL_PALETTES.length);
            for (const ring of spec.rings) {
              expect(Math.abs(ring.tiltDegrees)).toBeLessThanOrEqual(34);
              expect(ring.outerRadius).toBeLessThan(1000);
            }
          }
          expect(Math.abs(spec.rotationRad)).toBeLessThanOrEqual(0.45);
          expect(spec.bandCount).toBeGreaterThanOrEqual(5);
          expect(spec.bandCount).toBeLessThanOrEqual(11);
        }
      }
    }
  });

  it('reaches every ring count and every planet palette', () => {
    const ringCounts = new Set<number>();
    const palettes = new Set<number>();
    const moonPalettes = new Set<number>();
    for (let i = 0; i < 500; i += 1) {
      const planet = getBodyVisualSpec('seed-a', { id: `p-${i}`, kind: 'planet' });
      ringCounts.add(planet.ringCount);
      palettes.add(planet.paletteId);
      moonPalettes.add(getBodyVisualSpec('seed-a', { id: `m-${i}`, kind: 'moon' }).paletteId);
    }
    expect(ringCounts).toEqual(new Set([0, 1, 2, 3]));
    expect(palettes).toEqual(new Set(PLANET_VISUAL_PALETTES.map((_, i) => i)));
    expect(moonPalettes.size).toBeGreaterThan(3);
  });

  it('describes the body and its rings for assistive tech', () => {
    const ringless = getBodyVisualSpec('seed-a', { id: 'm-0', kind: 'moon' });
    expect(describeBodyVisual(ringless)).toContain('no rings');
    const planet = getBodyVisualSpec('seed-a', { id: 'p-1', kind: 'planet' });
    expect(describeBodyVisual(planet)).toContain(planet.paletteName);
    expect(describeBodyVisual(planet)).toContain('planet with');
  });
});

describe('cross-renderer agreement with orbit visuals', () => {
  it('gives the orbit marker the same palette, rings and tilt as the spec', () => {
    for (let i = 0; i < 200; i += 1) {
      for (const kind of ['planet', 'moon'] as const) {
        const id = `${kind === 'moon' ? 'm' : 'p'}-${i}`;
        const spec = getBodyVisualSpec('seed-a', { id, kind });
        const visuals = getOrbitBodyVisuals('seed-a', id, kind === 'moon');
        expect(visuals.ringCount).toBe(spec.ringCount);
        expect(visuals.ringTiltRad).toBeCloseTo(spec.ringTiltRad, 10);
        expect(visuals.palette.base).toBe(spec.primaryHex);
        expect(visuals.palette.accent).toBe(spec.secondaryHex);
        expect(visuals.palette.ringA).toBe(spec.ringHex);
        expect(visuals.palette.style).toBe(spec.surfaceStyle);
      }
    }
  });
});

describe('getStarVisualSpec', () => {
  it('fixes Sol as a G star at scale 1 for every seed', () => {
    for (const seed of SEEDS) {
      const star = getStarVisualSpec(seed, 'sol');
      expect(star.spectralClass).toBe('G');
      expect(star.displayRadiusScale).toBe(1);
      expect(star.color).toBe(getStarSpectrum(seed, 'sol').color);
    }
  });

  it('is deterministic, extends the spectrum, and varies by system', () => {
    const star = getStarVisualSpec('seed-a', 'kepler');
    expect(getStarVisualSpec('seed-a', 'kepler')).toEqual(star);
    expect(star.spectralClass).toBe(getStarSpectrum('seed-a', 'kepler').spectralClass);
    expect(star.color).toBe(getStarSpectrum('seed-a', 'kepler').color);
    expect(star.coronaColor).toMatch(HEX);
    expect(star.glowColor).toMatch(HEX);
    expect(star.displayRadiusScale).toBeGreaterThanOrEqual(0.85);
    expect(star.displayRadiusScale).toBeLessThanOrEqual(1.15);
    const scales = new Set(
      Array.from({ length: 60 }, (_, i) =>
        getStarVisualSpec('seed-a', `sys-${i}`).displayRadiusScale.toFixed(4)
      )
    );
    expect(scales.size).toBeGreaterThan(20);
  });
});
