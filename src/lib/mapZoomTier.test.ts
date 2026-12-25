import { describe, expect, it } from 'vitest';
import {
  MAP_ZOOM_TIER_START,
  formatLaneDistance,
  mapZoomTier,
  neighbourOrbitCap,
  orbitUnitPx,
  showsOrbits,
} from './mapZoomTier';

describe('mapZoomTier', () => {
  it('switches tiers exactly at 0.75x, 1.5x and 3.5x', () => {
    expect(mapZoomTier(0.1)).toBe('sector');
    expect(mapZoomTier(0.7499)).toBe('sector');
    expect(mapZoomTier(MAP_ZOOM_TIER_START.nav)).toBe('nav');
    expect(mapZoomTier(1.4999)).toBe('nav');
    expect(mapZoomTier(MAP_ZOOM_TIER_START.system)).toBe('system');
    expect(mapZoomTier(3.4999)).toBe('system');
    expect(mapZoomTier(MAP_ZOOM_TIER_START.deep)).toBe('deep');
    expect(mapZoomTier(10)).toBe('deep');
  });

  it('expands systems into orbits only at the system and deep tiers', () => {
    expect(['sector', 'nav', 'system', 'deep'].map((t) => showsOrbits(t as never))).toEqual([
      false,
      false,
      true,
      true,
    ]);
  });
});

describe('formatLaneDistance', () => {
  it('rounds to whole light-years in the sector overview', () => {
    expect(formatLaneDistance(4.2, 'sector')).toBe('4 LY');
    expect(formatLaneDistance(11.5, 'sector')).toBe('12 LY');
  });

  it('keeps one decimal at every closer tier, including whole numbers', () => {
    expect(formatLaneDistance(4.2, 'nav')).toBe('4.2 LY');
    expect(formatLaneDistance(11.84, 'system')).toBe('11.8 LY');
    expect(formatLaneDistance(12, 'deep')).toBe('12.0 LY');
  });
});

describe('orbit sizing', () => {
  it('grows with zoom and never shrinks below its floor', () => {
    expect(orbitUnitPx(0.1)).toBe(0.2);
    expect(orbitUnitPx(7)).toBeGreaterThan(orbitUnitPx(3.5));
  });

  it('caps a system to a share of the drawn gap to its nearest neighbour', () => {
    const cap = neighbourOrbitCap(4, 2, 200);
    expect(cap).toBeCloseTo((0.46 * 4 * 5 * 24 * 2) / 200);
    expect(neighbourOrbitCap(4, 2, 0)).toBeGreaterThan(0);
  });

  it('leaves a system with a normal neighbour gap at its full orbit size at every system zoom', () => {
    const extent = 829;
    for (const zoom of [1.5, 2.5, 3.5]) {
      expect(neighbourOrbitCap(8.4, zoom, extent)).toBeGreaterThan(orbitUnitPx(zoom));
    }
  });
});
