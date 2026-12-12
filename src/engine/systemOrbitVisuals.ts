import { createScopedRng } from './codexNaming';
import { getBodyVisualSpec, rgbToHex, type RgbTuple } from './celestialAppearance';

/**
 * Cosmetic surface spec for one body sprite: palette, cloud bands or marbled
 * markings, and tilted planetary rings. Derived only from seed + body id, so a
 * world's look is stable between sessions and carries no gameplay meaning —
 * in particular it never encodes scan state or safety, which the renderer
 * applies separately from the body's real fields.
 */
export type OrbitSurfaceStyle = 'bands' | 'terran' | 'marble' | 'crater';

export interface OrbitBodyPalette {
  readonly style: OrbitSurfaceStyle;
  readonly base: string;
  /** Band A / continent / vein colour. */
  readonly accent: string;
  /** Alternating band / vein colour. */
  readonly wash: string;
  readonly swirl: string;
  readonly ringA: string;
  readonly ringB: string;
}

/** Horizontal cloud belt; `y`/`height` are fractions of the body radius. */
export interface OrbitSurfaceBand {
  readonly y: number;
  readonly height: number;
  /** 0 = accent, 1 = wash. */
  readonly tone: 0 | 1;
}

export type OrbitMarkingKind = 'patch' | 'vein' | 'swirl' | 'crater' | 'spot';

/** Elliptical surface marking; all geometry is a fraction of the body radius. */
export interface OrbitSurfaceMarking {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly rotationRad: number;
  readonly kind: OrbitMarkingKind;
  /** 0 = accent, 1 = wash (veins only). */
  readonly tone: 0 | 1;
}

export interface OrbitBodyVisuals {
  readonly palette: OrbitBodyPalette;
  /** Tilted rings around planets (0–3); moons never have rings. Matches the canonical body spec. */
  readonly ringCount: number;
  readonly ringTiltRad: number;
  /** Relative display radius from the canonical spec (1 = nominal marker size). */
  readonly radiusScale: number;
  /** Slow spin of the surface pattern, radians. */
  readonly rotationRad: number;
  readonly bands: readonly OrbitSurfaceBand[];
  readonly markings: readonly OrbitSurfaceMarking[];
}

type Rng = () => number;

const randRange = (rng: Rng, min: number, max: number): number => min + rng() * (max - min);
const randInt = (rng: Rng, min: number, max: number): number =>
  Math.floor(rng() * (max - min + 1)) + min;

function bandSurface(rng: Rng): Pick<OrbitBodyVisuals, 'bands' | 'markings'> {
  const bandCount = randInt(rng, 6, 10);
  const bands = Array.from({ length: bandCount }, (_, i) => ({
    y: -1 + ((i + 0.5) * 2) / bandCount,
    height: (2 / bandCount) * randRange(rng, 0.65, 1.25),
    tone: (i % 2) as 0 | 1,
  }));
  const markings: OrbitSurfaceMarking[] =
    rng() > 0.32
      ? [
          {
            x: randRange(rng, -0.35, 0.35),
            y: randRange(rng, -0.35, 0.35),
            rx: 0.24,
            ry: 0.13,
            rotationRad: 0,
            kind: 'spot',
            tone: 0,
          },
        ]
      : [];
  return { bands, markings };
}

/** Elongated horizontal streaks (cloud swirls or marble veins) spanning the sphere. */
function streaks(
  rng: Rng,
  count: number,
  kind: 'swirl' | 'vein',
  yMax: number,
  ryRange: readonly [number, number],
  rotMax: number,
  alternateTone: boolean
): OrbitSurfaceMarking[] {
  return Array.from({ length: count }, (_, i) => ({
    x: 0,
    y: randRange(rng, -yMax, yMax),
    rx: 1.15,
    ry: randRange(rng, ryRange[0], ryRange[1]),
    rotationRad: randRange(rng, -rotMax, rotMax),
    kind,
    tone: alternateTone ? ((i % 2) as 0 | 1) : 1,
  }));
}

function terranSurface(rng: Rng): Pick<OrbitBodyVisuals, 'bands' | 'markings'> {
  const patches = Array.from({ length: randInt(rng, 4, 7) }, () => {
    const rx = randRange(rng, 0.28, 0.55);
    return {
      x: randRange(rng, -0.7, 0.7),
      y: randRange(rng, -0.7, 0.7),
      rx,
      ry: rx * randRange(rng, 0.55, 0.9),
      rotationRad: randRange(rng, 0, Math.PI),
      kind: 'patch' as const,
      tone: 0 as const,
    };
  });
  const swirls = streaks(rng, randInt(rng, 3, 6), 'swirl', 0.75, [0.12, 0.2], 0.35, false);
  return { bands: [], markings: [...patches, ...swirls] };
}

function marbleSurface(rng: Rng, cratered: boolean): Pick<OrbitBodyVisuals, 'bands' | 'markings'> {
  const veins = streaks(rng, randInt(rng, 4, 7), 'vein', 0.8, [0.1, 0.2], 0.3, true);
  const craters = cratered
    ? Array.from({ length: 4 }, () => {
        const r = randRange(rng, 0.14, 0.26);
        return {
          x: randRange(rng, -0.5, 0.5),
          y: randRange(rng, -0.5, 0.5),
          rx: r,
          ry: r,
          rotationRad: 0,
          kind: 'crater' as const,
          tone: 0 as const,
        };
      })
    : [];
  return { bands: [], markings: [...veins, ...craters] };
}

/**
 * Deterministic surface/ring spec for one body; same seed + id always yields
 * the same look. Palette, ring count/tilt and rotation come from the
 * canonical body spec (`celestialAppearance`) so orbit markers agree with
 * every other screen; only the band/marking pattern is drawn here.
 */
export function getOrbitBodyVisuals(
  originalSeed: string,
  bodyId: string,
  isMoon: boolean
): OrbitBodyVisuals {
  const kind = isMoon ? 'moon' : 'planet';
  const spec = getBodyVisualSpec(originalSeed, { id: bodyId, kind });
  const washBand: RgbTuple = spec.bandsRgb[0] ?? [0, 0, 0];
  const palette: OrbitBodyPalette = {
    style: spec.surfaceStyle,
    base: spec.primaryHex,
    accent: spec.secondaryHex,
    wash: rgbToHex(washBand),
    swirl: spec.swirlHex,
    ringA: spec.ringHex,
    ringB: spec.ringSecondaryHex,
  };
  const rng = createScopedRng(`${originalSeed}::orbit-surface::${bodyId}::${kind}`);
  const surface =
    palette.style === 'bands'
      ? bandSurface(rng)
      : palette.style === 'terran'
        ? terranSurface(rng)
        : marbleSurface(rng, palette.style === 'crater');
  return {
    palette,
    ringCount: spec.ringCount,
    ringTiltRad: spec.ringTiltRad,
    radiusScale: spec.radiusScale,
    rotationRad: spec.rotationRad,
    bands: surface.bands,
    markings: surface.markings,
  };
}

export interface OrbitStarfieldPoint {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly opacity: number;
}

/** Static screen-space backdrop stars for a system, seeded so reloads keep the same sky. */
export function getOrbitStarfield(
  originalSeed: string,
  systemId: string,
  width: number,
  height: number,
  count = 72
): readonly OrbitStarfieldPoint[] {
  const rng = createScopedRng(`${originalSeed}::orbit-starfield::${systemId}`);
  return Array.from({ length: count }, () => ({
    x: rng() * width,
    y: rng() * height,
    radius: randRange(rng, 0.5, 1.4),
    opacity: randRange(rng, 0.12, 0.65),
  }));
}
