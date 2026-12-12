/**
 * The single source of truth for how a star or body looks: palette, rings,
 * size and lander terrain tints, derived only from `originalSeed` + ids.
 * Every screen and minigame renders the same body from the same spec, so a
 * planet keeps its colours wherever it appears. Purely cosmetic — nothing
 * here encodes scan state, safety or any gameplay rule. Zero React, DOM,
 * Date, or Math.random() dependencies.
 */
import { createScopedRng } from './codexNaming';
import { getStarSpectrum, type StarSpectrum } from './systemOrbitLayout';

export type BodyKind = 'planet' | 'moon';
export type CelestialSurfaceStyle = 'bands' | 'terran' | 'marble' | 'crater';
export type RgbTuple = readonly [number, number, number];

/** Minimal body shape appearance needs; engine and screen bodies satisfy it. */
export interface AppearanceBody {
  readonly id: string;
  readonly kind: BodyKind;
}

/** One tilted ring system in the scan picture's permille space. */
export interface BodyVisualRing {
  /** Whole degrees from -34 to +34. */
  readonly tiltDegrees: number;
  readonly innerRadius: number;
  readonly outerRadius: number;
  /** Minor axis as a whole percent of the major axis. */
  readonly flatnessPercent: number;
  readonly seed: number;
}

/** A cyclone that twists the cloud bands around its centre (permille of the planet's radius). */
export interface BodyVisualEddy {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** Whole degrees of twist at the centre; negative turns the other way. */
  readonly twistDegrees: number;
}

export interface BodyVisualSpec {
  readonly bodyId: string;
  readonly kind: BodyKind;
  /** Palette index within the body's kind table. */
  readonly paletteId: number;
  /** Human-readable palette name, e.g. 'Saturn gold'. */
  readonly paletteName: string;
  /** Machine style name, e.g. 'SATURN_OCHRE'. */
  readonly styleName: string;
  readonly surfaceStyle: CelestialSurfaceStyle;
  /** Five cloud-band colours (RGB), light to dark; the last tints the rings. */
  readonly bandsRgb: readonly RgbTuple[];
  readonly primaryHex: string;
  readonly secondaryHex: string;
  readonly swirlHex: string;
  readonly ringHex: string;
  readonly ringSecondaryHex: string;
  /** Relative display radius: planets 0.85–1.25, moons 0.75–1.05. */
  readonly radiusScale: number;
  /** 0 for moons; 0–3 for planets. */
  readonly ringCount: number;
  /** Canonical tilt of the first ring, whole degrees -34…+34 (0 when ringless). */
  readonly ringTiltDeg: number;
  readonly ringTiltRad: number;
  readonly rings: readonly BodyVisualRing[];
  readonly eddies: readonly BodyVisualEddy[];
  readonly bandCount: number;
  readonly noiseSeed: number;
  /** Slow spin of the surface pattern, radians -0.45…+0.45. */
  readonly rotationRad: number;
  /** Lander surface tint derived from the palette's darkest band. */
  readonly terrainHex: string;
  /** Lander sky tint derived from the palette, kept near-black for legibility. */
  readonly skyHex: string;
}

interface PaletteRow {
  readonly name: string;
  readonly styleName: string;
  readonly surfaceStyle: CelestialSurfaceStyle;
  readonly bands: readonly RgbTuple[];
}

/** Planet palettes: [name, style name, surface style, five RGB bands]. */
export const PLANET_VISUAL_PALETTES: readonly PaletteRow[] = [
  {
    name: 'Saturn gold',
    styleName: 'SATURN_OCHRE',
    surfaceStyle: 'bands',
    bands: [
      [236, 208, 140],
      [214, 168, 96],
      [188, 134, 74],
      [244, 226, 176],
      [168, 112, 62],
    ],
  },
  {
    name: 'Earth ocean',
    styleName: 'EARTH_CLOUD_SWIRL',
    surfaceStyle: 'terran',
    bands: [
      [34, 92, 176],
      [58, 138, 206],
      [236, 242, 248],
      [48, 128, 84],
      [200, 214, 226],
    ],
  },
  {
    name: 'Neptune azure',
    styleName: 'NEPTUNE_AZURE',
    surfaceStyle: 'bands',
    bands: [
      [60, 156, 232],
      [94, 206, 238],
      [34, 104, 200],
      [150, 232, 244],
      [28, 76, 168],
    ],
  },
  {
    name: 'Crimson super-Jovian',
    styleName: 'CRIMSON_JOVIAN',
    surfaceStyle: 'bands',
    bands: [
      [198, 52, 46],
      [232, 112, 78],
      [140, 30, 40],
      [246, 178, 128],
      [104, 22, 36],
    ],
  },
  {
    name: 'Violet nebula world',
    styleName: 'AETHER_RINGWORLD',
    surfaceStyle: 'bands',
    bands: [
      [128, 78, 206],
      [182, 118, 232],
      [84, 52, 160],
      [238, 168, 226],
      [60, 36, 128],
    ],
  },
];

/** Moon palettes: barren/rocky variants, never ringed. */
export const MOON_VISUAL_PALETTES: readonly PaletteRow[] = [
  {
    name: 'Ashen marble',
    styleName: 'ASHEN_MARBLE',
    surfaceStyle: 'marble',
    bands: [
      [203, 213, 225],
      [148, 163, 184],
      [241, 245, 249],
      [100, 116, 139],
      [71, 85, 105],
    ],
  },
  {
    name: 'Rust crater',
    styleName: 'RUST_CRATER',
    surfaceStyle: 'crater',
    bands: [
      [185, 28, 28],
      [153, 27, 27],
      [252, 165, 165],
      [69, 10, 10],
      [127, 29, 29],
    ],
  },
  {
    name: 'Azure shard',
    styleName: 'AZURE_SHARD',
    surfaceStyle: 'marble',
    bands: [
      [56, 189, 248],
      [37, 99, 235],
      [224, 242, 254],
      [30, 64, 175],
      [14, 116, 144],
    ],
  },
  {
    name: 'Ochre debris',
    styleName: 'OCHRE_DEBRIS',
    surfaceStyle: 'crater',
    bands: [
      [234, 179, 8],
      [161, 98, 7],
      [254, 240, 138],
      [120, 53, 15],
      [217, 119, 6],
    ],
  },
  {
    name: 'Violet shard',
    styleName: 'VIOLET_SHARD',
    surfaceStyle: 'marble',
    bands: [
      [168, 85, 247],
      [88, 28, 135],
      [243, 232, 255],
      [216, 180, 254],
      [109, 40, 217],
    ],
  },
];

const MAX_RING_TILT_DEGREES = 34;
const RING_FIRST_INNER = 680;
const RING_SPACING = 90;
/** Lander sky keeps only this share of the palette colour, so white UI text stays readable. */
const SKY_SHADE = 0.16;
/** Lander terrain keeps this share of the darkest band. */
const TERRAIN_SHADE = 0.38;

type Rng = () => number;
const randRange = (rng: Rng, min: number, max: number): number => min + rng() * (max - min);
const randInt = (rng: Rng, min: number, max: number): number =>
  Math.floor(rng() * (max - min + 1)) + min;

export function rgbToHex([r, g, b]: RgbTuple): string {
  const part = (n: number): string =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

function scaledHex([r, g, b]: RgbTuple, shade: number): string {
  return rgbToHex([r * shade, g * shade, b * shade]);
}

function hexToRgb(hex: string): RgbTuple {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixedWithWhite(hex: string, weight: number): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex([r + (255 - r) * weight, g + (255 - g) * weight, b + (255 - b) * weight]);
}

function ringAt(rng: Rng, index: number): BodyVisualRing {
  const innerRadius = RING_FIRST_INNER + index * RING_SPACING + randInt(rng, 0, 20);
  return Object.freeze({
    tiltDegrees: randInt(rng, -MAX_RING_TILT_DEGREES, MAX_RING_TILT_DEGREES),
    innerRadius,
    outerRadius: innerRadius + randInt(rng, 40, 90),
    flatnessPercent: randInt(rng, 16, 30),
    seed: randInt(rng, 0, 65535),
  });
}

function eddyAt(rng: Rng): BodyVisualEddy {
  const sign = rng() < 0.5 ? -1 : 1;
  return Object.freeze({
    x: randInt(rng, -500, 500),
    y: randInt(rng, -500, 500),
    radius: randInt(rng, 220, 420),
    twistDegrees: sign * randInt(rng, 90, 270),
  });
}

/**
 * The canonical visual spec for one body, from `originalSeed` + body id/kind
 * alone — attempt-independent, so every screen and minigame draws the same
 * body. Fully frozen: callers share it, never mutate it.
 */
export function getBodyVisualSpec(originalSeed: string, body: AppearanceBody): BodyVisualSpec {
  const rng = createScopedRng(`${originalSeed}::celestial-body::${body.id}::${body.kind}`);
  const palettes = body.kind === 'moon' ? MOON_VISUAL_PALETTES : PLANET_VISUAL_PALETTES;
  const paletteId = randInt(rng, 0, palettes.length - 1);
  const palette = palettes[paletteId];
  const ringCount = body.kind === 'moon' ? 0 : randInt(rng, 0, 3);
  const rings = Array.from({ length: ringCount }, (_, i) => ringAt(rng, i));
  const eddies = Array.from(
    { length: body.kind === 'moon' ? randInt(rng, 0, 1) : randInt(rng, 2, 3) },
    () => eddyAt(rng)
  );
  const ringTiltDeg = rings[0]?.tiltDegrees ?? 0;
  const bands = palette.bands;
  return Object.freeze({
    bodyId: body.id,
    kind: body.kind,
    paletteId,
    paletteName: palette.name,
    styleName: palette.styleName,
    surfaceStyle: palette.surfaceStyle,
    bandsRgb: Object.freeze(
      bands.map((band): RgbTuple => Object.freeze([band[0], band[1], band[2]]))
    ),
    primaryHex: rgbToHex(bands[1]),
    secondaryHex: rgbToHex(bands[2]),
    swirlHex: rgbToHex(bands[3]),
    ringHex: rgbToHex(bands[3]),
    ringSecondaryHex: rgbToHex(bands[4]),
    radiusScale: body.kind === 'moon' ? randRange(rng, 0.75, 1.05) : randRange(rng, 0.85, 1.25),
    ringCount,
    ringTiltDeg,
    ringTiltRad: (ringTiltDeg * Math.PI) / 180,
    rings: Object.freeze(rings),
    eddies: Object.freeze(eddies),
    bandCount: randInt(rng, 5, 11),
    noiseSeed: randInt(rng, 1, 65535),
    rotationRad: randRange(rng, -0.45, 0.45),
    terrainHex: scaledHex(bands[4], TERRAIN_SHADE),
    skyHex: scaledHex(bands[2], SKY_SHADE),
  });
}

export interface StarVisualSpec extends StarSpectrum {
  /** Corona tint: the spectral colour lightened toward white. */
  readonly coronaColor: string;
  /** Outer glow tint: the spectral colour lightened further. */
  readonly glowColor: string;
  /** Relative display radius, 0.85–1.15 (Sol fixed at 1). */
  readonly displayRadiusScale: number;
}

/** Host-star appearance for a system, from `originalSeed` + `systemId`; Sol is always G at scale 1. */
export function getStarVisualSpec(originalSeed: string, systemId: string): StarVisualSpec {
  const spectrum = getStarSpectrum(originalSeed, systemId);
  if (systemId === 'sol') {
    return Object.freeze({
      ...spectrum,
      coronaColor: mixedWithWhite(spectrum.color, 0.35),
      glowColor: mixedWithWhite(spectrum.color, 0.6),
      displayRadiusScale: 1,
    });
  }
  const rng = createScopedRng(`${originalSeed}::star-visual::${systemId}`);
  return Object.freeze({
    ...spectrum,
    coronaColor: mixedWithWhite(spectrum.color, 0.35),
    glowColor: mixedWithWhite(spectrum.color, 0.6),
    displayRadiusScale: randRange(rng, 0.85, 1.15),
  });
}

/** One-line description for assistive tech, e.g. 'Saturn gold planet with 2 ring systems'. */
export function describeBodyVisual(spec: BodyVisualSpec): string {
  const ringText =
    spec.ringCount === 0
      ? 'no rings'
      : `${String(spec.ringCount)} ring system${spec.ringCount > 1 ? 's' : ''}`;
  return `${spec.paletteName} ${spec.kind} with ${ringText}`;
}
