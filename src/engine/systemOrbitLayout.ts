/**
 * Pure, deterministic layout helpers for the Star System Orbit View (US-023).
 *
 * Everything here is purely cosmetic: spectral star colour, orbital ring radii
 * and per-body phase angles are derived from the world seed so the diagram is
 * stable between sessions. Nothing in this file affects travel time, Energy
 * cost, scanning or landing rules.
 *
 * Zero React, DOM, Date, or Math.random() dependencies.
 */

import { createScopedRng } from './codexNaming';

export type SpectralClass = 'O' | 'B' | 'A' | 'F' | 'G' | 'K' | 'M';

export interface StarSpectrum {
  readonly spectralClass: SpectralClass;
  /** Harvard-scheme display colour (hex). */
  readonly color: string;
}

const SPECTRA: Readonly<Record<SpectralClass, string>> = {
  O: '#9bb0ff',
  B: '#aabfff',
  A: '#cad7ff',
  F: '#f8f7ff',
  G: '#fff4ea',
  K: '#ffd2a1',
  M: '#ffcc6f',
};

/** Relative abundance weights (cool dwarfs are far more common than hot giants). */
const SPECTRAL_WEIGHTS: readonly (readonly [SpectralClass, number])[] = [
  ['O', 1],
  ['B', 3],
  ['A', 6],
  ['F', 10],
  ['G', 15],
  ['K', 25],
  ['M', 40],
];

const SOL_ID = 'sol';

/** Host-star spectral class + colour for a system, from `originalSeed` + `systemId`. Sol is always G. */
export function getStarSpectrum(originalSeed: string, systemId: string): StarSpectrum {
  if (systemId === SOL_ID) return { spectralClass: 'G', color: SPECTRA.G };
  const total = SPECTRAL_WEIGHTS.reduce((sum, [, w]) => sum + w, 0);
  let roll = createScopedRng(`${originalSeed}::star-spectrum::${systemId}`)() * total;
  for (const [spectralClass, weight] of SPECTRAL_WEIGHTS) {
    roll -= weight;
    if (roll < 0) return { spectralClass, color: SPECTRA[spectralClass] };
  }
  return { spectralClass: 'M', color: SPECTRA.M };
}

/** Arbitrary but stable phase angle (radians, `[0, 2π)`) for a body's dot on its ring. */
export function getBodyPhaseAngle(originalSeed: string, bodyId: string): number {
  return createScopedRng(`${originalSeed}::orbit-phase::${bodyId}`)() * Math.PI * 2;
}

/** Minimal body shape the layout needs; both engine and screen bodies satisfy it. */
export interface OrbitLayoutBody {
  readonly id: string;
  /** Used only to estimate label width for overlap avoidance. */
  readonly name?: string;
  readonly parentBodyId?: string | null;
}

export interface OrbitPlacement {
  readonly bodyId: string;
  readonly parentBodyId: string | null;
  /** Ring radius around the parent (host star for planets, parent planet for moons). */
  readonly ringRadius: number;
  /** Ring vertical squash factor (1 = circle). */
  readonly ringRatio: number;
  readonly angle: number;
  /** Dot position in layout space, origin at the host star. */
  readonly x: number;
  readonly y: number;
}

export interface SystemOrbitLayout {
  readonly placements: readonly OrbitPlacement[];
  /** Farthest ring reach from the host star, so views can start zoomed out when it exceeds their radius. */
  readonly extent: number;
}

/** Marker + label metrics shared with the renderer so layout and drawing agree. */
export const PLANET_DOT_RADIUS = 5.5;
export const MOON_DOT_RADIUS = 3;
export const LABEL_CHAR_WIDTH = 4.6;
/** Extra width reserved for the Unsafe warning icon beside the name. */
export const LABEL_ICON_WIDTH = 12;
const MIN_LABEL_WIDTH = 44;
/** Name line sits this far below the dot; the element line a further LABEL_LINE_GAP below it. */
export const LABEL_NAME_OFFSET = 9;
export const LABEL_LINE_GAP = 9;
const LABEL_BOTTOM_PAD = 3;
const OVERLAP_MARGIN = 2;
const STAR_CLEARANCE = 16;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
/** Angles tried per ring; a moon with no free angle moves out one ring step and retries. */
const ANGLES_PER_RING = 48;
const MAX_MOON_RING_BUMPS = 3;

export interface LabelBox {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export const FIRST_PLANET_RADIUS = 60;
export const PLANET_RING_STEP = 46;
export const FIRST_MOON_RADIUS = 50;
export const MOON_RING_STEP = 24;
const MAX_RING_SQUASH = 0.14;
const MAX_PLANET_SCALE = 1.3;
const MIN_PLANET_SCALE = 0.55;

function ringRatioFor(originalSeed: string, bodyId: string): number {
  const rng = createScopedRng(`${originalSeed}::orbit-ratio::${bodyId}`);
  return 1 - rng() * MAX_RING_SQUASH;
}

function place(
  originalSeed: string,
  body: OrbitLayoutBody,
  parent: OrbitPlacement | null,
  ringRadius: number,
  attempt = 0
): OrbitPlacement {
  const angle = (getBodyPhaseAngle(originalSeed, body.id) + attempt * GOLDEN_ANGLE) % (Math.PI * 2);
  const ringRatio = parent ? 1 : ringRatioFor(originalSeed, body.id);
  return {
    bodyId: body.id,
    parentBodyId: parent ? parent.bodyId : null,
    ringRadius,
    ringRatio,
    angle,
    x: (parent?.x ?? 0) + Math.cos(angle) * ringRadius,
    y: (parent?.y ?? 0) + Math.sin(angle) * ringRadius * ringRatio,
  };
}

interface PlanetGroup {
  readonly planet: OrbitLayoutBody;
  readonly moons: readonly OrbitLayoutBody[];
  /** Unscaled planet ring radius. */
  readonly ring: number;
  /** Outer moon ring radius (0 without moons); moons keep a fixed on-screen size. */
  readonly moonReach: number;
}

/** Planets in list order (inner → outer) with their moons. Orphan moons become planets. */
function groupPlanets(bodies: readonly OrbitLayoutBody[]): readonly PlanetGroup[] {
  const ids = new Set(bodies.map((b) => b.id));
  const isMoon = (b: OrbitLayoutBody) => !!b.parentBodyId && ids.has(b.parentBodyId);
  return bodies
    .filter((b) => !isMoon(b))
    .map((planet, index) => {
      const moons = bodies.filter((b) => b.parentBodyId === planet.id);
      return {
        planet,
        moons,
        ring: FIRST_PLANET_RADIUS + index * PLANET_RING_STEP,
        moonReach: moons.length > 0 ? FIRST_MOON_RADIUS + (moons.length - 1) * MOON_RING_STEP : 0,
      };
    });
}

/** Largest planet-ring scale at which every planet's ring plus its moon rings stays within `maxRadius`. */
function fitPlanetScale(groups: readonly PlanetGroup[], maxRadius: number): number {
  const fits = groups.map((g) => Math.max(0.1, maxRadius - g.moonReach) / g.ring);
  return Math.max(MIN_PLANET_SCALE, Math.min(MAX_PLANET_SCALE, ...fits));
}

/** Bounding box of a body's dot plus its two-line label, in layout space. */
export function getLabelBox(body: OrbitLayoutBody, placement: OrbitPlacement): LabelBox {
  const dot = placement.parentBodyId === null ? PLANET_DOT_RADIUS : MOON_DOT_RADIUS;
  const nameWidth = (body.name ?? body.id).length * LABEL_CHAR_WIDTH + LABEL_ICON_WIDTH;
  const half = Math.max(nameWidth, MIN_LABEL_WIDTH) / 2;
  return {
    x0: placement.x - half,
    x1: placement.x + half,
    y0: placement.y - dot,
    y1: placement.y + dot + LABEL_NAME_OFFSET + LABEL_LINE_GAP + LABEL_BOTTOM_PAD,
  };
}

function boxesOverlap(a: LabelBox, b: LabelBox): boolean {
  return (
    a.x0 < b.x1 + OVERLAP_MARGIN &&
    b.x0 < a.x1 + OVERLAP_MARGIN &&
    a.y0 < b.y1 + OVERLAP_MARGIN &&
    b.y0 < a.y1 + OVERLAP_MARGIN
  );
}

/**
 * Picks the first seeded angle (stepping by the golden angle) whose dot + label
 * clears every occupied box. Moons that find none move out one ring step and retry;
 * the least-overlapping candidate is the last-resort fallback.
 */
function placeClear(
  originalSeed: string,
  body: OrbitLayoutBody,
  parent: OrbitPlacement | null,
  ringRadius: number,
  occupied: readonly LabelBox[]
): OrbitPlacement {
  const bumps = parent ? MAX_MOON_RING_BUMPS : 0;
  let best = place(originalSeed, body, parent, ringRadius, 0);
  let bestHits = Infinity;
  for (let attempt = 0; attempt < ANGLES_PER_RING * (bumps + 1); attempt++) {
    const bump = Math.floor(attempt / ANGLES_PER_RING) * MOON_RING_STEP;
    const candidate = place(originalSeed, body, parent, ringRadius + bump, attempt);
    const box = getLabelBox(body, candidate);
    const hits = occupied.filter((o) => boxesOverlap(box, o)).length;
    if (hits === 0) return candidate;
    if (hits < bestHits) {
      best = candidate;
      bestHits = hits;
    }
  }
  return best;
}

interface LayoutAcc {
  readonly placements: readonly OrbitPlacement[];
  readonly occupied: readonly LabelBox[];
}

function placeGroup(
  originalSeed: string,
  g: PlanetGroup,
  scale: number,
  acc: LayoutAcc
): LayoutAcc {
  const planetPlacement = placeClear(originalSeed, g.planet, null, g.ring * scale, acc.occupied);
  const start: LayoutAcc = {
    placements: [...acc.placements, planetPlacement],
    occupied: [...acc.occupied, getLabelBox(g.planet, planetPlacement)],
  };
  return g.moons.reduce((a, moon, i) => {
    const ring = FIRST_MOON_RADIUS + i * MOON_RING_STEP;
    const moonPlacement = placeClear(originalSeed, moon, planetPlacement, ring, a.occupied);
    return {
      placements: [...a.placements, moonPlacement],
      occupied: [...a.occupied, getLabelBox(moon, moonPlacement)],
    };
  }, start);
}

function ringReach(p: OrbitPlacement, byId: ReadonlyMap<string, OrbitPlacement>): number {
  const parent = p.parentBodyId ? byId.get(p.parentBodyId) : undefined;
  return (parent ? Math.hypot(parent.x, parent.y) : 0) + p.ringRadius;
}

/**
 * Lays out planets on concentric rings around the host star (inner → outer in
 * list order) and moons on small rings around their parent planet. Planet rings
 * shrink (down to a floor) so the system fits `maxRadius`; moon rings keep a fixed
 * size. Each body starts at its seeded angle and is rotated by golden-angle steps
 * until its dot + label overlaps nothing placed before it, so the diagram stays
 * readable without any collision solver. Moons whose parent is missing from the
 * list are placed as planets so nothing disappears.
 */
export function layoutSystemOrbits(
  originalSeed: string,
  bodies: readonly OrbitLayoutBody[],
  maxRadius: number
): SystemOrbitLayout {
  const groups = groupPlanets(bodies);
  const scale = fitPlanetScale(groups, maxRadius);
  const star: LabelBox = {
    x0: -STAR_CLEARANCE,
    y0: -STAR_CLEARANCE,
    x1: STAR_CLEARANCE,
    y1: STAR_CLEARANCE,
  };
  const { placements } = groups.reduce<LayoutAcc>(
    (acc, g) => placeGroup(originalSeed, g, scale, acc),
    {
      placements: [],
      occupied: [star],
    }
  );
  const byId = new Map(placements.map((p) => [p.bodyId, p]));
  return {
    placements,
    extent: Math.max(FIRST_PLANET_RADIUS, ...placements.map((p) => ringReach(p, byId))),
  };
}
