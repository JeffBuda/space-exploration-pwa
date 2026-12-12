import { describe, expect, it } from 'vitest';
import { getBodyVisualSpec } from '@/engine/celestialAppearance';
import {
  buildPlanetField,
  clarityPercent,
  gridSizeFor,
  mosaicOf,
  PLANET_GRID_CELLS,
  planetPixel,
} from './planetField';

describe('the shared planet field', () => {
  const spec = getBodyVisualSpec('seed-a', { id: 'kepler-b', kind: 'planet' });

  it('starts at 10 cells and ends at full resolution', () => {
    expect(gridSizeFor(0, 18)).toBe(PLANET_GRID_CELLS.MIN);
    expect(gridSizeFor(18, 18)).toBe(PLANET_GRID_CELLS.FULL);
    expect(gridSizeFor(99, 18)).toBe(PLANET_GRID_CELLS.FULL);
  });

  it('sharpens with every scan', () => {
    const sizes = Array.from({ length: 19 }, (_, scans) => gridSizeFor(scans, 18));
    expect(sizes.every((size, i) => i === 0 || size > sizes[i - 1])).toBe(true);
  });

  it('reports clarity as a whole percent', () => {
    expect([clarityPercent(0, 18), clarityPercent(9, 18), clarityPercent(18, 18)]).toEqual([
      0, 50, 100,
    ]);
  });

  it('draws the body opaque at the centre and leaves the corner clear', () => {
    const ringless = { ...spec, rings: [] };
    expect(planetPixel(ringless, 0, 0)[3]).toBe(255);
    expect(planetPixel(ringless, 990, 990)[3]).toBe(0);
  });

  it('draws a ring in front of the planet and behind it', () => {
    const ring = {
      tiltDegrees: 0,
      innerRadius: 700,
      outerRadius: 800,
      flatnessPercent: 25,
      seed: 3,
    };
    const ringed = { ...spec, rings: [ring] };
    expect(planetPixel(ringed, 750, 0)[3]).toBeGreaterThan(0);
    expect(planetPixel(ringed, 0, 190)).not.toEqual(planetPixel({ ...spec, rings: [] }, 0, 190));
    expect(planetPixel(ringed, 0, -190)).toEqual(planetPixel({ ...spec, rings: [] }, 0, -190));
    expect(planetPixel(ringed, 0, -190)).not.toEqual([0, 0, 0, 0]);
  });

  it('makes the same picture twice and a mosaic of every size', () => {
    const field = buildPlanetField(spec);
    expect(buildPlanetField(spec)).toEqual(field);
    const mosaic = mosaicOf(field, 10);
    expect(mosaic).toHaveLength(10 * 10 * 4);
    expect(mosaicOf(field, PLANET_GRID_CELLS.FULL)).toEqual(field);
  });

  it('paints moons ringless whatever the seed', () => {
    for (let i = 0; i < 20; i += 1) {
      const moon = getBodyVisualSpec('seed-a', { id: `m-${i}`, kind: 'moon' });
      expect(moon.rings).toEqual([]);
      expect(planetPixel(moon, 750, 0)[3]).toBe(0);
    }
  });
});
