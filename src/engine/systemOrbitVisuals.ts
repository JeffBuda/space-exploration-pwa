import { createScopedRng } from './codexNaming';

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
  /** Tilted rings around planets (0–2); moons never have rings. */
  readonly ringCount: number;
  readonly ringTiltRad: number;
  /** Slow spin of the surface pattern, radians. */
  readonly rotationRad: number;
  readonly bands: readonly OrbitSurfaceBand[];
  readonly markings: readonly OrbitSurfaceMarking[];
}

/** Palette rows: [style, base, accent, wash, swirl, ringA, ringB]. */
type PaletteRow = readonly [OrbitSurfaceStyle, string, string, string, string, string, string];

const PLANET_PALETTES: readonly PaletteRow[] = [
  ['bands', '#d99b43', '#8c5327', '#f5d594', '#fde68a', '#e6c280', '#9e7642'],
  ['terran', '#1d4ed8', '#15803d', '#38bdf8', '#f8fafc', '#93c5fd', '#3b82f6'],
  ['bands', '#0284c7', '#1e3a8a', '#67e8f9', '#e0f2fe', '#67e8f9', '#0284c7'],
  ['bands', '#dc2626', '#7f1d1d', '#fb923c', '#fde047', '#fca5a5', '#b91c1c'],
  ['bands', '#7c3aed', '#3b0764', '#c084fc', '#f5d0fe', '#d8b4fe', '#6d28d9'],
  ['bands', '#0d9488', '#115e59', '#5eead4', '#ccfbf1', '#99f6e4', '#0f766e'],
  ['terran', '#b45309', '#78350f', '#f59e0b', '#fef3c7', '#fcd34d', '#92400e'],
];

/** Moon rows omit ring colours (moons never render rings): ringA = wash, ringB = accent. */
const MOON_PALETTES: readonly PaletteRow[] = [
  ['marble', '#cbd5e1', '#64748b', '#f8fafc', '#f8fafc', '#f8fafc', '#64748b'],
  ['terran', '#2563eb', '#16a34a', '#38bdf8', '#f8fafc', '#93c5fd', '#3b82f6'],
  ['marble', '#eab308', '#a16207', '#fef08a', '#fef08a', '#fde68a', '#a16207'],
  ['marble', '#38bdf8', '#1e40af', '#e0f2fe', '#e0f2fe', '#67e8f9', '#1e40af'],
  ['crater', '#991b1b', '#450a0a', '#fca5a5', '#fca5a5', '#fca5a5', '#450a0a'],
  ['marble', '#a855f7', '#581c87', '#f3e8ff', '#f3e8ff', '#d8b4fe', '#581c87'],
  ['bands', '#d97706', '#78350f', '#fde68a', '#fde68a', '#fcd34d', '#78350f'],
];

function toPalette([style, base, accent, wash, swirl, ringA, ringB]: PaletteRow): OrbitBodyPalette {
  return { style, base, accent, wash, swirl, ringA, ringB };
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

/** Deterministic surface/ring spec for one body; same seed + id always yields the same look. */
export function getOrbitBodyVisuals(
  originalSeed: string,
  bodyId: string,
  isMoon: boolean
): OrbitBodyVisuals {
  const rng = createScopedRng(
    `${originalSeed}::orbit-visual::${bodyId}::${isMoon ? 'moon' : 'planet'}`
  );
  const palettes = isMoon ? MOON_PALETTES : PLANET_PALETTES;
  const palette = toPalette(palettes[Math.floor(rng() * palettes.length)]);
  const ringCount = isMoon || rng() >= 0.4 ? 0 : 1 + Math.floor(rng() * 2);
  const ringTiltRad = ringCount > 0 ? randRange(rng, -0.56, 0.56) : 0;
  const rotationRad = randRange(rng, -0.45, 0.45);
  const surface =
    palette.style === 'bands'
      ? bandSurface(rng)
      : palette.style === 'terran'
        ? terranSurface(rng)
        : marbleSurface(rng, palette.style === 'crater');
  return {
    palette,
    ringCount,
    ringTiltRad,
    rotationRad,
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
