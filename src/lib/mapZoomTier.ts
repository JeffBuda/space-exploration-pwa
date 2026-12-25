import { GAME_CONSTANTS } from '@/engine/constants';

/**
 * The Star Map discloses detail by zoom alone:
 * sector (overview) -> nav (route planning) -> system (orbits) -> deep (moons and starports).
 */
export type MapZoomTier = 'sector' | 'nav' | 'system' | 'deep';

/** First zoom (inclusive) of each tier after `sector`. */
export const MAP_ZOOM_TIER_START = { nav: 0.75, system: 1.5, deep: 3.5 } as const;

export function mapZoomTier(zoom: number): MapZoomTier {
  if (zoom >= MAP_ZOOM_TIER_START.deep) return 'deep';
  if (zoom >= MAP_ZOOM_TIER_START.system) return 'system';
  if (zoom >= MAP_ZOOM_TIER_START.nav) return 'nav';
  return 'sector';
}

/** True once systems expand into their star, planets and moons. */
export function showsOrbits(tier: MapZoomTier): boolean {
  return tier === 'system' || tier === 'deep';
}

/** Lane length: whole light-years in the sector overview, one decimal everywhere closer. */
export function formatLaneDistance(distanceLY: number, tier: MapZoomTier): string {
  return tier === 'sector' ? `${Math.round(distanceLY)} LY` : `${distanceLY.toFixed(1)} LY`;
}

/** Share of the gap to the nearest neighbouring star that a system's rings may fill. */
const NEIGHBOUR_CLEARANCE = 0.46;

/** Orbit size at the deep tier's first zoom: roomy enough for 11px labels under each body. */
const DEEP_ORBIT_UNIT = 1.25;

/** Screen px per orbit-layout unit; grows linearly with zoom so moons separate as you zoom in. */
export function orbitUnitPx(zoom: number): number {
  return Math.max((zoom / MAP_ZOOM_TIER_START.deep) * DEEP_ORBIT_UNIT, 0.2);
}

/**
 * Largest orbit-unit size at which a system's rings stay clear of its nearest neighbour. The gap is
 * measured as drawn (render spacing included): the map spreads stars apart so a system can be
 * vast, and measuring the unspread gap would squeeze its inner planets into a crowd.
 */
export function neighbourOrbitCap(nearestLY: number, zoom: number, extent: number): number {
  const drawnLY = nearestLY * GAME_CONSTANTS.MAP_RENDER_SPACING_SCALE;
  const nearestPx = drawnLY * GAME_CONSTANTS.PIXELS_PER_LY * zoom;
  return (NEIGHBOUR_CLEARANCE * nearestPx) / Math.max(extent, 1);
}
