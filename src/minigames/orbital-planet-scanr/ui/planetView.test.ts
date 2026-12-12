import { describe, expect, it } from 'vitest';
import { PLANET } from './planetConstants';
import { planetFor } from './planetFor';
import { PLANET_PALETTES } from './planetPalettes';
import {
  buildPlanetField,
  clarityPercent,
  describePlanet,
  gridSizeFor,
  mosaicOf,
  planetPixel,
} from './planetView';

describe('the planet picture', () => {
  const planet = planetFor('picture');

  it('has a palette for every id', () => {
    expect(PLANET_PALETTES).toHaveLength(PLANET.PALETTE_COUNT);
  });

  it('starts at 10 cells and ends at full resolution', () => {
    expect(gridSizeFor(0, 18)).toBe(PLANET.GRID_CELLS.MIN);
    expect(gridSizeFor(18, 18)).toBe(PLANET.GRID_CELLS.FULL);
    expect(gridSizeFor(99, 18)).toBe(PLANET.GRID_CELLS.FULL);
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

  it('draws the planet opaque at the centre and leaves the corner clear', () => {
    expect(planetPixel({ ...planet, rings: [] }, 0, 0)[3]).toBe(255);
    expect(planetPixel({ ...planet, rings: [] }, 990, 990)[3]).toBe(0);
  });

  it('draws a ring in front of the planet and behind it', () => {
    const ring = {
      tiltDegrees: 0,
      innerRadius: 700,
      outerRadius: 800,
      flatnessPercent: 25,
      seed: 3,
    };
    const ringed = { ...planet, rings: [ring] };
    expect(planetPixel(ringed, 750, 0)[3]).toBeGreaterThan(0);
    expect(planetPixel(ringed, 0, 190)).not.toEqual(planetPixel({ ...planet, rings: [] }, 0, 190));
    expect(planetPixel(ringed, 0, -190)).toEqual(planetPixel({ ...planet, rings: [] }, 0, -190));
    expect(planetPixel(ringed, 0, -190)).not.toEqual([0, 0, 0, 0]);
  });

  it('makes the same picture twice and a mosaic of every size', () => {
    const field = buildPlanetField(planet);
    expect(buildPlanetField(planet)).toEqual(field);
    const mosaic = mosaicOf(field, 10);
    expect(mosaic).toHaveLength(10 * 10 * 4);
    expect(mosaicOf(field, PLANET.GRID_CELLS.FULL)).toEqual(field);
  });

  it('names the planet and its rings for assistive tech', () => {
    expect(describePlanet({ ...planet, rings: [] })).toMatch(/no rings$/);
    expect(
      describePlanet({
        ...planet,
        rings: planet.rings.slice(0, 1).length ? planet.rings.slice(0, 1) : [],
      })
    ).toMatch(/planet with/);
  });
});

describe('the seeded planet', () => {
  const planets = Array.from({ length: 200 }, (_, i) => planetFor(`k${String(i)}`));

  it('keeps every planet inside its limits across many keys', () => {
    for (const planet of planets) {
      expect(planet.rings.length).toBeLessThanOrEqual(PLANET.MAX_RINGS);
      expect(planet.paletteId).toBeLessThan(PLANET.PALETTE_COUNT);
      for (const ring of planet.rings) {
        expect(Math.abs(ring.tiltDegrees)).toBeLessThanOrEqual(PLANET.MAX_RING_TILT_DEGREES);
        expect(ring.outerRadius).toBeLessThan(1000);
      }
    }
  });

  it('varies the ring count and the palette', () => {
    expect(new Set(planets.map((p) => p.rings.length))).toEqual(new Set([0, 1, 2, 3]));
    expect(new Set(planets.map((p) => p.paletteId)).size).toBe(PLANET.PALETTE_COUNT);
  });

  it('is the same planet for the same key', () => {
    expect(planetFor('same')).toEqual(planetFor('same'));
  });
});
