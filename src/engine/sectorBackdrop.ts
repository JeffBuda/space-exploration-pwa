/**
 * Distant-sky backdrop for the far Star Map, drawn over the revealed galaxy only. Every revealed
 * system and every charted lane between two revealed systems is a region: a disc of
 * `BACKDROP_HALO_LY` around the system, or a capsule of that radius along the lane. The union of
 * the regions is a thin, irregular band that hugs the revealed systems. Each region gets an even
 * scatter of dim specks and a few galaxies at a fixed density per square light-year; the rest of
 * the sky is plain black, and unknown space stays empty. Rings and spokes reach out to the first
 * ring that holds the farthest revealed point plus `BACKDROP_REACH_MARGIN_LY`. Pure function of
 * `originalSeed` and the revealed galaxy, so the sky is fixed for the whole save. Coordinates are
 * map light-years from Sol.
 */
import { UNIVERSE_LAYOUT } from './constants';
import { createScopedRng } from './codexNaming';

/** Index into the map's sky palette: 0 white, 1 cool, 2 warm. */
export type SkyTint = 0 | 1 | 2;

export interface BackdropPoint {
  readonly x: number;
  readonly y: number;
}

/** A revealed system, the centre of a halo. */
export interface BackdropAnchor extends BackdropPoint {
  readonly id: string;
}

/** A charted lane between two revealed systems; its halo is a capsule along the lane. */
export interface BackdropLane {
  readonly id: string;
  readonly from: BackdropPoint;
  readonly to: BackdropPoint;
}

export interface BackdropSpeck extends BackdropPoint {
  readonly radiusPx: number;
  readonly opacity: number;
  readonly tint: SkyTint;
}

export interface BackdropGalaxy extends BackdropPoint {
  readonly radiusPx: number;
  /** Minor over major axis, 0-1. */
  readonly axisRatio: number;
  /** Radians. */
  readonly angle: number;
  readonly opacity: number;
}

export interface SectorBackdrop {
  readonly specks: readonly BackdropSpeck[];
  readonly galaxies: readonly BackdropGalaxy[];
  /** Range rings around Sol, in map LY, out to the first one that holds the revealed galaxy. */
  readonly ringsLY: readonly number[];
  /** Radial compass lines, radians. */
  readonly spokeAngles: readonly number[];
  /** Outer reach of the compass lines (the outermost ring), in map LY. */
  readonly reachLY: number;
}

/** Closest ring spacing, in map LY. Wider galaxies double it until the ring count fits. */
export const BACKDROP_RING_STEP_LY = 5;
/** Most rings drawn at once; the ring spacing doubles past this. */
export const BACKDROP_MAX_RINGS = 24;
/** One radial line every 10 degrees. */
export const BACKDROP_SPOKE_COUNT = 36;
const SPOKE_STEP = (Math.PI * 2) / BACKDROP_SPOKE_COUNT;
/** How far a revealed system's sky reaches: 8 travel LY, in map LY. */
export const BACKDROP_HALO_LY = 8 * UNIVERSE_LAYOUT.MAP_LY_PER_TRAVEL_LY;
/** The compass rings run this far past the farthest revealed system, in map LY. */
export const BACKDROP_REACH_MARGIN_LY = 20 * UNIVERSE_LAYOUT.MAP_LY_PER_TRAVEL_LY;
/** Area of the 20-travel-LY disc the sky was first tuned on, in square map LY. */
const TUNING_DISC_AREA = Math.PI * BACKDROP_REACH_MARGIN_LY * BACKDROP_REACH_MARGIN_LY;
/** Expected specks per square map LY: twice the first tuning's 20 per tuning disc. */
const SPECKS_PER_SQ_LY = 40 / TUNING_DISC_AREA;
const GALAXIES_PER_SQ_LY = 0.4 / TUNING_DISC_AREA;

const between = (rng: () => number, min: number, max: number): number => min + rng() * (max - min);

const pickTint = (rng: () => number): SkyTint => (rng() < 0.8 ? 0 : rng() < 0.5 ? 1 : 2);

/** Whole number of items near `expected`, rounding the fraction with one draw. */
function countNear(rng: () => number, expected: number): number {
  return Math.floor(expected) + (rng() < expected % 1 ? 1 : 0);
}

interface Region {
  readonly key: string;
  readonly from: BackdropPoint;
  readonly to: BackdropPoint;
}

/** A point spread evenly over the region's capsule: along its length, then across the halo. */
function regionPoint(rng: () => number, region: Region): BackdropPoint {
  const t = rng();
  const angle = rng() * Math.PI * 2;
  const r = Math.sqrt(rng()) * BACKDROP_HALO_LY;
  return {
    x: region.from.x + (region.to.x - region.from.x) * t + Math.cos(angle) * r,
    y: region.from.y + (region.to.y - region.from.y) * t + Math.sin(angle) * r,
  };
}

interface Scenery {
  readonly specks: readonly BackdropSpeck[];
  readonly galaxies: readonly BackdropGalaxy[];
}

/** The scenery of one region, fixed by the seed and the region's key alone. */
function regionScenery(originalSeed: string, region: Region): Scenery {
  const rng = createScopedRng(`${originalSeed}::sky::${region.key}`);
  const length = Math.hypot(region.to.x - region.from.x, region.to.y - region.from.y);
  const area = Math.PI * BACKDROP_HALO_LY * BACKDROP_HALO_LY + 2 * BACKDROP_HALO_LY * length;
  const specks = Array.from({ length: countNear(rng, SPECKS_PER_SQ_LY * area) }, () => ({
    ...regionPoint(rng, region),
    radiusPx: between(rng, 0.3, 0.9),
    opacity: 0.08 + 0.4 * Math.pow(rng(), 3),
    tint: pickTint(rng),
  }));
  const galaxies = Array.from({ length: countNear(rng, GALAXIES_PER_SQ_LY * area) }, () => ({
    ...regionPoint(rng, region),
    radiusPx: between(rng, 1.2, 2.4),
    axisRatio: between(rng, 0.3, 0.7),
    angle: rng() * Math.PI,
    opacity: between(rng, 0.2, 0.5),
  }));
  return { specks, galaxies };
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
  anchors: readonly BackdropAnchor[] = [],
  lanes: readonly BackdropLane[] = []
): SectorBackdrop {
  const regions: Region[] = [
    ...anchors.map((a) => ({ key: a.id, from: a, to: a })),
    ...lanes.map((lane) => ({ key: lane.id, from: lane.from, to: lane.to })),
  ];
  const scenery = regions.map((region) => regionScenery(originalSeed, region));
  const farthest = Math.max(
    0,
    ...anchors.map((a) => Math.hypot(a.x, a.y) + BACKDROP_REACH_MARGIN_LY)
  );
  const rings = backdropRings(farthest);
  const spokeOffset = createScopedRng(`${originalSeed}::sky-spokes`)() * SPOKE_STEP;
  return {
    specks: scenery.flatMap((s) => s.specks),
    galaxies: scenery.flatMap((s) => s.galaxies),
    ringsLY: rings,
    spokeAngles: Array.from(
      { length: BACKDROP_SPOKE_COUNT },
      (_, i) => spokeOffset + i * SPOKE_STEP
    ),
    reachLY: rings[rings.length - 1],
  };
}
