/**
 * The planet picture as pure integer maths: one colour per cell of a square
 * picture whose coordinates run from -1000 to +1000 permille. The picture is
 * built once at full resolution from a body's canonical visual spec; a scan
 * only chooses how coarse a mosaic of it to show. Integer-only, so every
 * surface paints the identical body.
 */
import type {
  BodyVisualEddy,
  BodyVisualRing,
  BodyVisualSpec,
  RgbTuple,
} from '@/engine/celestialAppearance';

export const PLANET_GRID_CELLS = { MIN: 10, FULL: 256 } as const;

export const PLANET_RADIUS = 600;
const UNIT = 1000;
const UNIT_SQUARED = UNIT * UNIT;
const LIGHT = { x: -480, y: -480, z: 732 } as const;
const AMBIENT = 150;
type Rgba = readonly [number, number, number, number];
const CLEAR: Rgba = [0, 0, 0, 0];
const { MIN: MIN_GRID, FULL: FULL_GRID } = PLANET_GRID_CELLS;

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

function roundDiv(numerator: number, denominator: number): number {
  return Math.round(numerator / denominator) + 0;
}

function isqrt(n: number): number {
  if (n < 1) return 0;
  const guess = Math.floor(Math.sqrt(n));
  if (guess * guess > n) return guess - 1;
  return (guess + 1) * (guess + 1) <= n ? guess + 1 : guess;
}

function halfWave(degrees: number): number {
  const product = degrees * (180 - degrees);
  return roundDiv(4000 * product, 40500 - product);
}

const SINE_TABLE: readonly number[] = Array.from({ length: 360 }, (_, degrees) =>
  degrees < 180 ? halfWave(degrees) : -halfWave(degrees - 180)
);

function sinPermille(degrees: number): number {
  return SINE_TABLE[((Math.round(degrees) % 360) + 360) % 360];
}

function cosPermille(degrees: number): number {
  return sinPermille(degrees + 90);
}

/** A well-mixed value from 0 to 255 for one lattice point. */
function latticeValue(seed: number, ix: number, iy: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) & 255;
}

/** Smooth noise from 0 to 255 at (x, y) permille, on a lattice `cell` permille wide. */
function valueNoise(seed: number, x: number, y: number, cell: number): number {
  const ix = Math.floor(x / cell);
  const iy = Math.floor(y / cell);
  const fx = x - ix * cell;
  const fy = y - iy * cell;
  const top = roundDiv(
    latticeValue(seed, ix, iy) * (cell - fx) + latticeValue(seed, ix + 1, iy) * fx,
    cell
  );
  const bottom = roundDiv(
    latticeValue(seed, ix, iy + 1) * (cell - fx) + latticeValue(seed, ix + 1, iy + 1) * fx,
    cell
  );
  return roundDiv(top * (cell - fy) + bottom * fy, cell);
}

/** A stable value from 0 to 255 for a whole-number slot, such as one cloud band. */
function slotValue(seed: number, slot: number): number {
  return latticeValue(seed, slot, 0);
}

const mix = (a: RgbTuple, b: RgbTuple, weight: number): RgbTuple => [
  roundDiv(a[0] * (UNIT - weight) + b[0] * weight, UNIT),
  roundDiv(a[1] * (UNIT - weight) + b[1] * weight, UNIT),
  roundDiv(a[2] * (UNIT - weight) + b[2] * weight, UNIT),
];

const scale = (color: RgbTuple, permille: number): RgbTuple => [
  clamp(roundDiv(color[0] * permille, UNIT), 0, 255),
  clamp(roundDiv(color[1] * permille, UNIT), 0, 255),
  clamp(roundDiv(color[2] * permille, UNIT), 0, 255),
];

function rotate(x: number, y: number, degrees: number): readonly [number, number] {
  const cos = cosPermille(degrees);
  const sin = sinPermille(degrees);
  return [roundDiv(x * cos - y * sin, UNIT), roundDiv(x * sin + y * cos, UNIT)];
}

function twist(eddy: BodyVisualEddy, [x, y]: readonly [number, number]): readonly [number, number] {
  const dx = x - eddy.x;
  const dy = y - eddy.y;
  const distanceSquared = dx * dx + dy * dy;
  if (distanceSquared >= eddy.radius * eddy.radius) return [x, y];
  const degrees = roundDiv(eddy.twistDegrees * (eddy.radius - isqrt(distanceSquared)), eddy.radius);
  const [rx, ry] = rotate(dx, dy, degrees);
  return [eddy.x + rx, eddy.y + ry];
}

function bandAt(spec: BodyVisualSpec, slot: number): RgbTuple {
  const bands = spec.bandsRgb;
  return bands[slotValue(spec.noiseSeed, slot) % bands.length];
}

/** The cloud band colour at a warped point of the disc, before lighting. */
function bandColor(spec: BodyVisualSpec, [wx, wy]: readonly [number, number]): RgbTuple {
  const seed = spec.noiseSeed;
  const cloud = valueNoise(seed, wx + UNIT, wy + UNIT, 180);
  const wobble = roundDiv(sinPermille(roundDiv(wx * 18, 100)) * 40, UNIT);
  const along = Math.max(0, wy + UNIT + roundDiv(cloud - 128, 2) + wobble) * spec.bandCount;
  const slot = Math.floor(along / (2 * UNIT));
  const edge = clamp(roundDiv((along - slot * 2 * UNIT - 1300) * UNIT, 700), 0, UNIT);
  const tone = 880 + roundDiv(slotValue(seed, slot + 97) * 160, 255);
  const streak = 940 + roundDiv(valueNoise(seed + 13, wx + UNIT, wy + UNIT, 55) * 120, 255);
  return scale(
    mix(bandAt(spec, slot), bandAt(spec, slot + 1), edge),
    roundDiv(tone * streak, UNIT)
  );
}

function sphereColor(spec: BodyVisualSpec, x: number, y: number): RgbTuple | null {
  const nx = roundDiv(x * UNIT, PLANET_RADIUS);
  const ny = roundDiv(y * UNIT, PLANET_RADIUS);
  const flat = nx * nx + ny * ny;
  if (flat > UNIT_SQUARED) return null;
  const nz = isqrt(UNIT_SQUARED - flat);
  const warped = spec.eddies.reduce<readonly [number, number]>(
    (point, eddy) => twist(eddy, point),
    [nx, ny]
  );
  const lambert = Math.max(0, roundDiv(nx * LIGHT.x + ny * LIGHT.y + nz * LIGHT.z, UNIT));
  return scale(bandColor(spec, warped), AMBIENT + roundDiv((UNIT - AMBIENT) * lambert, UNIT));
}

interface RingHit {
  readonly color: RgbTuple;
  readonly alpha: number;
  /** True for the half of the ring nearer the viewer, drawn over the planet. */
  readonly front: boolean;
}

function ringHit(spec: BodyVisualSpec, ring: BodyVisualRing, x: number, y: number): RingHit | null {
  const [u, v] = rotate(x, y, -ring.tiltDegrees);
  const stretched = roundDiv(v * 100, ring.flatnessPercent);
  const radius = isqrt(u * u + stretched * stretched);
  if (radius < ring.innerRadius || radius > ring.outerRadius) return null;
  const grain = valueNoise(ring.seed, radius, 0, 14);
  const bands = spec.bandsRgb;
  const dark = bands[4];
  const light = bands[3];
  return {
    color: mix(dark, light, roundDiv(grain * UNIT, 255)),
    alpha: 120 + roundDiv(grain * 110, 255),
    front: v > 0,
  };
}

function over(base: Rgba, color: RgbTuple, alpha: number): Rgba {
  if (base[3] === 0) return [color[0], color[1], color[2], alpha];
  const [r, g, b] = mix([base[0], base[1], base[2]], color, roundDiv(alpha * UNIT, 255));
  return [r, g, b, Math.max(base[3], alpha)];
}

/** The colour of the picture at (x, y) permille; transparent where there is only space. */
export function planetPixel(spec: BodyVisualSpec, x: number, y: number): Rgba {
  const sphere = sphereColor(spec, x, y);
  const hits = spec.rings.flatMap((ring) => ringHit(spec, ring, x, y) ?? []);
  const start: Rgba = sphere ? [sphere[0], sphere[1], sphere[2], 255] : CLEAR;
  const behind = sphere ? [] : hits.filter((hit) => !hit.front);
  const ahead = hits.filter((hit) => hit.front);
  return [...behind, ...ahead].reduce((pixel, hit) => over(pixel, hit.color, hit.alpha), start);
}

/** The centre of cell `index` of `cells`, in permille from -1000 to +1000. */
const cellCentre = (index: number, cells: number): number =>
  Math.floor(((2 * index + 1) * UNIT) / cells) - UNIT;

/** The whole picture at full resolution, as RGBA bytes row by row. */
export function buildPlanetField(spec: BodyVisualSpec): Uint8ClampedArray<ArrayBuffer> {
  const field = new Uint8ClampedArray(FULL_GRID * FULL_GRID * 4);
  for (let row = 0; row < FULL_GRID; row += 1) {
    for (let column = 0; column < FULL_GRID; column += 1) {
      const pixel = planetPixel(spec, cellCentre(column, FULL_GRID), cellCentre(row, FULL_GRID));
      field.set(pixel, (row * FULL_GRID + column) * 4);
    }
  }
  return field;
}

/** The field sampled at the centres of a `grid` by `grid` mosaic. */
export function mosaicOf(
  field: Uint8ClampedArray<ArrayBuffer>,
  grid: number
): Uint8ClampedArray<ArrayBuffer> {
  const mosaic = new Uint8ClampedArray(grid * grid * 4);
  const sourceOf = (cell: number): number => Math.floor(((2 * cell + 1) * FULL_GRID) / (2 * grid));
  for (let row = 0; row < grid; row += 1) {
    for (let column = 0; column < grid; column += 1) {
      const from = (sourceOf(row) * FULL_GRID + sourceOf(column)) * 4;
      mosaic.set(field.subarray(from, from + 4), (row * grid + column) * 4);
    }
  }
  return mosaic;
}

/** Cells across the mosaic after `scanProgress` of `target` scans: 10 at the start, full at the end. */
export function gridSizeFor(scanProgress: number, target: number): number {
  const done = clamp(scanProgress, 0, target);
  return MIN_GRID + roundDiv((FULL_GRID - MIN_GRID) * done * done, target * target);
}

/** Whole percent of full resolution reached. */
export const clarityPercent = (scanProgress: number, target: number): number =>
  Math.floor((clamp(scanProgress, 0, target) * 100) / target);
