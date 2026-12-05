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
}

export const FIRST_PLANET_RADIUS = 60;
export const PLANET_RING_STEP = 46;
export const FIRST_MOON_RADIUS = 28;
export const MOON_RING_STEP = 14;
const MAX_RING_SQUASH = 0.14;
const MAX_PLANET_SCALE = 1.3;

function ringRatioFor(originalSeed: string, bodyId: string): number {
  const rng = createScopedRng(`${originalSeed}::orbit-ratio::${bodyId}`);
  return 1 - rng() * MAX_RING_SQUASH;
}

function place(
  originalSeed: string,
  body: OrbitLayoutBody,
  parent: OrbitPlacement | null,
  ringRadius: number
): OrbitPlacement {
  const angle = getBodyPhaseAngle(originalSeed, body.id);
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
  return Math.min(MAX_PLANET_SCALE, ...fits);
}

/**
 * Lays out planets on concentric rings around the host star (inner → outer in
 * list order) and moons on small rings around their parent planet. Planet rings
 * shrink so the whole system fits within `maxRadius`; moon rings keep a fixed size
 * so they stay readable in crowded systems. Moons whose parent is missing from the
 * list are placed as planets so nothing disappears.
 */
export function layoutSystemOrbits(
  originalSeed: string,
  bodies: readonly OrbitLayoutBody[],
  maxRadius: number
): SystemOrbitLayout {
  const groups = groupPlanets(bodies);
  const scale = fitPlanetScale(groups, maxRadius);
  const placements = groups.flatMap((g) => {
    const planetPlacement = place(originalSeed, g.planet, null, g.ring * scale);
    const moonPlacements = g.moons.map((moon, i) =>
      place(originalSeed, moon, planetPlacement, FIRST_MOON_RADIUS + i * MOON_RING_STEP)
    );
    return [planetPlacement, ...moonPlacements];
  });
  return { placements };
}
