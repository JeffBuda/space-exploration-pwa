/**
 * Cartography backdrop for the far Star Map: nebula wisps, faint specks and a compass wheel
 * centred on Sol. It draws the known galaxy only: wisps and specks gather in a halo around every
 * revealed system, and the rings and spokes reach out to the first ring that holds the farthest
 * one. So the backdrop grows with exploration and never shrinks. Pure function of `originalSeed`
 * and the revealed positions; coordinates are map light-years from Sol.
 */
import { UNIVERSE_LAYOUT } from './constants';
import { createScopedRng } from './codexNaming';

export interface BackdropCloud {
  readonly x: number;
  readonly y: number;
  /** Radius of the wisp in map LY, so it scales with the map's zoom. */
  readonly radiusLY: number;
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
  /** Range rings around Sol, in map LY, out to the first one that holds every revealed system. */
  readonly ringsLY: readonly number[];
  /** Radial compass lines, radians. */
  readonly spokeAngles: readonly number[];
  /** Outer reach of the compass lines (the outermost ring), in map LY. */
  readonly reachLY: number;
}

/** A revealed system: an id (for its seeded wisps) and where it sits, in map LY from Sol. */
export interface BackdropAnchor {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

/** Closest ring spacing, in map LY. Wider galaxies double it until the ring count fits. */
export const BACKDROP_RING_STEP_LY = 5;
/** Most rings drawn at once; the ring spacing doubles past this. */
export const BACKDROP_MAX_RINGS = 24;
/** One radial line every 10 degrees. */
export const BACKDROP_SPOKE_COUNT = 36;
const SPOKE_STEP = (Math.PI * 2) / BACKDROP_SPOKE_COUNT;
/** How far a revealed system's wisps and specks spread: 20 travel LY, in map LY. */
export const BACKDROP_HALO_LY = 20 * UNIVERSE_LAYOUT.MAP_LY_PER_TRAVEL_LY;
const CLOUDS_PER_ANCHOR = 3;
const SPECKS_PER_ANCHOR = 6;

const between = (rng: () => number, min: number, max: number): number => min + rng() * (max - min);

/** A point in a disc of `radiusLY` around `centre`, uniform by area. */
function discPoint(
  rng: () => number,
  centre: BackdropAnchor,
  radiusLY: number
): { x: number; y: number } {
  const angle = rng() * Math.PI * 2;
  const r = Math.sqrt(rng()) * radiusLY;
  return { x: centre.x + Math.cos(angle) * r, y: centre.y + Math.sin(angle) * r };
}

/** The wisps and specks of one revealed system, fixed by the seed and the system's id alone. */
function anchorScenery(originalSeed: string, anchor: BackdropAnchor) {
  const rng = createScopedRng(`${originalSeed}::sector-backdrop::${anchor.id}`);
  const clouds = Array.from({ length: CLOUDS_PER_ANCHOR }, () => ({
    ...discPoint(rng, anchor, BACKDROP_HALO_LY * 0.6),
    radiusLY: between(rng, BACKDROP_HALO_LY * 0.45, BACKDROP_HALO_LY * 0.9),
    opacity: between(rng, 0.07, 0.16),
    tint: Math.min(2, Math.floor(rng() * 3)) as 0 | 1 | 2,
  }));
  const specks = Array.from({ length: SPECKS_PER_ANCHOR }, () => ({
    ...discPoint(rng, anchor, BACKDROP_HALO_LY),
    radiusPx: between(rng, 0.5, 1.3),
    opacity: between(rng, 0.15, 0.6),
  }));
  return { clouds, specks };
}

/** Ring spacing for a galaxy reaching `reachLY`: 5, 10, 20, 40 ... so each step reuses the last rings. */
export function backdropRingStep(reachLY: number, step = BACKDROP_RING_STEP_LY): number {
  return reachLY / step > BACKDROP_MAX_RINGS ? backdropRingStep(reachLY, step * 2) : step;
}

/** Rings from the first out to the first one at or beyond `farthestLY`; never fewer than one. */
export function backdropRings(farthestLY: number): readonly number[] {
  const step = backdropRingStep(farthestLY);
  const count = Math.max(1, Math.ceil(farthestLY / step));
  return Array.from({ length: count }, (_, i) => (i + 1) * step);
}

export function buildSectorBackdrop(
  originalSeed: string,
  anchors: readonly BackdropAnchor[] = []
): SectorBackdrop {
  const scenery = anchors.map((anchor) => anchorScenery(originalSeed, anchor));
  const rings = backdropRings(Math.max(0, ...anchors.map((a) => Math.hypot(a.x, a.y))));
  const spokeOffset = createScopedRng(`${originalSeed}::sector-spokes`)() * SPOKE_STEP;
  return {
    clouds: scenery.flatMap((s) => s.clouds),
    specks: scenery.flatMap((s) => s.specks),
    ringsLY: rings,
    spokeAngles: Array.from(
      { length: BACKDROP_SPOKE_COUNT },
      (_, i) => spokeOffset + i * SPOKE_STEP
    ),
    reachLY: rings[rings.length - 1],
  };
}
