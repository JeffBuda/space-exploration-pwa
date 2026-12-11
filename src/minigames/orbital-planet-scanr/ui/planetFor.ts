import { drawBelow, rngSeed } from '@/minigames/kit/rng32';
import type { PlanetAppearance, PlanetEddy, PlanetRing } from '../types';
import { PLANET } from './planetConstants';

const PLANET_SALT = 702;
const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;

/** A draw source: each call to `draw` moves the generator on. */
interface SeededRng {
  state: number;
}

function seedOf(key: string): number {
  const hash = Array.from(key).reduce(
    (h, char) => Math.imul(h ^ char.charCodeAt(0), FNV_PRIME) >>> 0,
    FNV_OFFSET
  );
  return rngSeed(hash + Math.imul(PLANET_SALT + 1, 0x9e3779b9));
}

function draw(rng: SeededRng, min: number, max: number): number {
  const next = drawBelow(rng.state, max - min + 1);
  rng.state = next.state;
  return min + next.value;
}
const RING_FIRST_INNER = 680;
const RING_SPACING = 90;

function ringAt(rng: SeededRng, index: number): PlanetRing {
  const tilt = PLANET.MAX_RING_TILT_DEGREES;
  const innerRadius = RING_FIRST_INNER + index * RING_SPACING + draw(rng, 0, 20);
  return {
    tiltDegrees: draw(rng, -tilt, tilt),
    innerRadius,
    outerRadius: innerRadius + draw(rng, 40, 90),
    flatnessPercent: draw(rng, 16, 30),
    seed: draw(rng, 0, 65535),
  };
}

function eddyAt(rng: SeededRng): PlanetEddy {
  const sign = draw(rng, 0, 1) === 0 ? -1 : 1;
  return {
    x: draw(rng, -500, 500),
    y: draw(rng, -500, 500),
    radius: draw(rng, 220, 420),
    twistDegrees: sign * draw(rng, 90, 270),
  };
}

/** The planet that comes into focus in the attempt identified by `key`. */
export function planetFor(key: string): PlanetAppearance {
  const rng: SeededRng = { state: seedOf(key) };
  const { BAND_COUNT, EDDY_COUNT, MAX_RINGS, PALETTE_COUNT } = PLANET;
  const ringCount = draw(rng, 0, MAX_RINGS);
  const eddyCount = draw(rng, EDDY_COUNT.MIN, EDDY_COUNT.MAX);
  return {
    paletteId: draw(rng, 0, PALETTE_COUNT - 1),
    bandCount: draw(rng, BAND_COUNT.MIN, BAND_COUNT.MAX),
    noiseSeed: draw(rng, 1, 65535),
    rings: Array.from({ length: ringCount }, (_, index) => ringAt(rng, index)),
    eddies: Array.from({ length: eddyCount }, () => eddyAt(rng)),
  };
}
