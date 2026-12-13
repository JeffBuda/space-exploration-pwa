/** Mining Probe Lander's seeded course: terrain, pads and limits for a body profile. */
import { createScopedRng, type SeededRng } from '@/engine/codexNaming';
import { MINIGAME } from '@/engine/constants';
import { resolveParams } from '@/engine/minigames/params';
import type { Course, Params } from '@/engine/minigames/minigame.types';
import { LANDER } from './constants';
import { LANDER_PARAMS } from './params';
import type { LanderConfig, LanderPad, LanderProfile, LanderStar } from './types';

const COURSE_SALT = 611;
export const STEP_X = LANDER.WORLD_WIDTH / LANDER.SEGMENTS;
export const MILLI = 1000;

interface Difficulty {
  readonly gravityStep: number;
  readonly roughness: number;
  readonly padCount: number;
  readonly safeMaxVy: number;
  readonly safeMaxVx: number;
}

/** Gravity per step in mm/s: 2.8 and 4.5 m/s² (moon, planet), one more on an Unsafe body. */
const GRAVITY_STEP = {
  moon: { Safe: 47, Unsafe: 63 },
  planet: { Safe: 75, Unsafe: 92 },
} as const;

function difficultyFor({ kind, safety }: LanderProfile): Difficulty {
  const unsafe = safety === 'Unsafe';
  return {
    gravityStep: GRAVITY_STEP[kind][safety],
    roughness: unsafe ? 1.05 : 0.8,
    padCount: kind === 'moon' || unsafe ? 2 : 3,
    safeMaxVy: unsafe ? 14_000 : 18_000,
    safeMaxVx: unsafe ? 7000 : 10_000,
  };
}

const PAD_SEGMENTS = 3;

/** The profile of a run's course; a run without one (an older save) is a Safe planet. */
export function landerProfileOf(course: Course | undefined): LanderProfile {
  return {
    kind: course?.kind === 'moon' ? 'moon' : 'planet',
    safety: course?.safety === 'Unsafe' ? 'Unsafe' : 'Safe',
  };
}

function roughHeights(rng: SeededRng, roughness: number): readonly number[] {
  const minY = LANDER.WORLD_HEIGHT * 0.56;
  const maxY = LANDER.WORLD_HEIGHT * 0.9;
  const first = LANDER.WORLD_HEIGHT * 0.75 + (rng() - 0.5) * 50 * MILLI;
  return Array.from({ length: LANDER.SEGMENTS }).reduce<readonly number[]>(
    (heights, _, i) => {
      const drift = (rng() - 0.5) * 68 * MILLI * roughness;
      return [...heights, Math.round(Math.max(minY, Math.min(maxY, heights[i] + drift)))];
    },
    [Math.round(first)]
  );
}

interface PadSpan {
  readonly start: number;
  readonly end: number;
}

function padSpans(rng: SeededRng, padCount: number): readonly PadSpan[] {
  const zoneSpan = Math.floor((LANDER.SEGMENTS - 4) / padCount);
  return Array.from({ length: padCount }, (_, p) => {
    const slack = Math.max(0, zoneSpan - PAD_SEGMENTS - 1);
    const start = 2 + p * zoneSpan + Math.floor(rng() * (slack + 1));
    return { start, end: start + PAD_SEGMENTS };
  });
}

function flattenPads(heights: readonly number[], spans: readonly PadSpan[]) {
  const padYs = spans.map((span) => {
    const slice = heights.slice(span.start, span.end + 1);
    return Math.round(slice.reduce((sum, h) => sum + h, 0) / slice.length);
  });
  const pads: readonly LanderPad[] = spans.map((span, i) => ({
    x1: span.start * STEP_X,
    x2: span.end * STEP_X,
    y: padYs[i],
  }));
  const terrain = heights.map((h, i) => {
    const padIndex = spans.findIndex((span) => i >= span.start && i <= span.end);
    return padIndex < 0 ? h : padYs[padIndex];
  });
  return { terrain, pads };
}

function makeStars(rng: SeededRng): readonly LanderStar[] {
  const count = Math.floor((LANDER.WORLD_WIDTH * LANDER.WORLD_HEIGHT) / MILLI / MILLI / 4800);
  return Array.from({ length: count }, () => ({
    x: Math.round(rng() * LANDER.WORLD_WIDTH),
    y: Math.round(rng() * LANDER.WORLD_HEIGHT * 0.78),
    radius: rng() < 0.8 ? 1 : 1.7,
    alpha: 0.25 + rng() * 0.65,
  }));
}

const DEFAULT_PARAMS = resolveParams(LANDER_PARAMS);
const PERCENT = 100;

const scaled = (value: number, percent: number): number => Math.round((value * percent) / PERCENT);

/** The course of the attempt identified by `key`: terrain, pads and limits for its body profile, under `params` (the defaults when absent). */
export function landerConfigFor(
  key: string,
  params: Params = DEFAULT_PARAMS,
  course?: Course
): LanderConfig {
  const tuning = resolveParams(LANDER_PARAMS, params);
  const difficulty = difficultyFor(landerProfileOf(course));
  const rng = createScopedRng(key, COURSE_SALT);
  const spans = padSpans(rng, difficulty.padCount);
  const { terrain, pads } = flattenPads(roughHeights(rng, difficulty.roughness), spans);
  const fromLeft = rng() < 0.5;
  return {
    terrain,
    pads,
    gravityStep: scaled(difficulty.gravityStep, tuning.gravityPercent),
    flightSteps: tuning.flightSeconds * MINIGAME.STEPS_PER_SECOND,
    fuelFull: scaled(LANDER.FUEL_FULL, tuning.fuelPercent),
    mainAccelStep: scaled(LANDER.MAIN_ACCEL_STEP, tuning.thrusterPercent),
    sideAccelStep: scaled(LANDER.SIDE_ACCEL_STEP, tuning.thrusterPercent),
    mainBurnStep: scaled(LANDER.MAIN_BURN_STEP, tuning.thrusterPercent),
    sideBurnStep: scaled(LANDER.SIDE_BURN_STEP, tuning.thrusterPercent),
    padEdgeTolerance: scaled(LANDER.PAD_EDGE_TOLERANCE, tuning.padTolerancePercent),
    safeMaxVy: scaled(difficulty.safeMaxVy, tuning.safeSpeedPercent),
    safeMaxVx: scaled(difficulty.safeMaxVx, tuning.safeSpeedPercent),
    startX: LANDER.WORLD_WIDTH * (fromLeft ? 0.22 : 0.78),
    startVx: scaled(fromLeft ? LANDER.START_VX : -LANDER.START_VX, tuning.startSpeedPercent),
    startVy: scaled(LANDER.START_VY, tuning.startSpeedPercent),
    stars: makeStars(rng),
  };
}
