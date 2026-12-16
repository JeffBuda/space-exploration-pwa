/**
 * Seeded cartography backdrop for the far Star Map: nebula wisps, faint specks and a compass
 * wheel centred on Sol. Cosmetic only and a pure function of `originalSeed`, so the sky never
 * changes with what the player has discovered. Coordinates are light-years from Sol.
 */
import { createScopedRng } from './codexNaming';

export interface BackdropCloud {
  readonly x: number;
  readonly y: number;
  /** Screen px radius of the wisp (never zoom-scaled). */
  readonly radiusPx: number;
  readonly opacity: number;
  /** 0-2: picks one of the map's three tint tokens. */
  readonly tint: 0 | 1 | 2;
}

export interface BackdropSpeck {
  readonly x: number;
  readonly y: number;
  readonly radiusPx: number;
  readonly opacity: number;
}

export interface SectorBackdrop {
  readonly clouds: readonly BackdropCloud[];
  readonly specks: readonly BackdropSpeck[];
  /** Range rings around Sol, in light-years. */
  readonly ringsLY: readonly number[];
  /** Radial compass lines, radians. */
  readonly spokeAngles: readonly number[];
  /** Outer reach of the compass lines, in light-years. */
  readonly reachLY: number;
}

/** Evenly spaced range rings (every 5 LY out to 100 LY), like a chart's concentric graticule. */
export const BACKDROP_RING_STEP_LY = 5;
export const BACKDROP_RINGS_LY: readonly number[] = Array.from(
  { length: 20 },
  (_, i) => (i + 1) * BACKDROP_RING_STEP_LY
);
/** One radial line every 10 degrees. */
export const BACKDROP_SPOKE_COUNT = 36;
const SPOKE_COUNT = BACKDROP_SPOKE_COUNT;
const INNER_RADIUS_LY = 24;
const OUTER_RADIUS_LY = 110;
const CLOUD_COUNT = 70;
const SPECK_COUNT = 220;

const between = (rng: () => number, min: number, max: number): number => min + rng() * (max - min);

/** A point in a disc of `radiusLY` around Sol, uniform by area. */
function discPoint(rng: () => number, radiusLY: number): { x: number; y: number } {
  const angle = rng() * Math.PI * 2;
  const r = Math.sqrt(rng()) * radiusLY;
  return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
}

function radiusFor(index: number, count: number): number {
  return index < count / 2 ? INNER_RADIUS_LY : OUTER_RADIUS_LY;
}

export function buildSectorBackdrop(originalSeed: string): SectorBackdrop {
  const rng = createScopedRng(`${originalSeed}::sector-backdrop`);
  const clouds = Array.from({ length: CLOUD_COUNT }, (_, i) => ({
    ...discPoint(rng, radiusFor(i, CLOUD_COUNT)),
    radiusPx: between(rng, 28, 90),
    opacity: between(rng, 0.04, 0.12),
    tint: Math.min(2, Math.floor(rng() * 3)) as 0 | 1 | 2,
  }));
  const specks = Array.from({ length: SPECK_COUNT }, (_, i) => ({
    ...discPoint(rng, radiusFor(i, SPECK_COUNT)),
    radiusPx: between(rng, 0.5, 1.3),
    opacity: between(rng, 0.15, 0.6),
  }));
  const spokeOffset = rng() * ((Math.PI * 2) / SPOKE_COUNT);
  const spokeAngles = Array.from(
    { length: SPOKE_COUNT },
    (_, i) => spokeOffset + (i * Math.PI * 2) / SPOKE_COUNT
  );
  return {
    clouds,
    specks,
    ringsLY: BACKDROP_RINGS_LY,
    spokeAngles,
    reachLY: BACKDROP_RINGS_LY[BACKDROP_RINGS_LY.length - 1],
  };
}
