/** Mining Probe Lander's seeded course, its oracle pilot and its binding into the minigame framework. */
import { lookup } from '@/lib/records';
import { createScopedRng, type SeededRng } from '@/engine/codexNaming';
import { LANDER } from './constants';
import { LANDER_PARAMS } from './params';
import { resolveParams } from '@/engine/minigames/params';
import type { Course, Params } from '@/engine/minigames/minigame.types';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { bindMinigame, type MinigameEntry, type PlannedInput } from '@/engine/minigames/bind';
import { LANDER_SIM } from './sim';
import type {
  LanderConfig,
  LanderInput,
  LanderPad,
  LanderProfile,
  LanderSimState,
  LanderStar,
} from './types';

const COURSE_SALT = 611;
const STEP_X = LANDER.WORLD_WIDTH / LANDER.SEGMENTS;
const MILLI = 1000;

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
/** The context that keys a body's attempts. */
export function landerContext(bodyId: string, profile: LanderProfile): string {
  return `${bodyId}|${profile.safety}|${profile.kind}`;
}

/** The course facts a run carries: what its body is. */
export const landerCourse = (profile: LanderProfile): Course => ({
  kind: profile.kind,
  safety: profile.safety,
});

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
    safeMaxVy: scaled(difficulty.safeMaxVy, tuning.safeSpeedPercent),
    safeMaxVx: scaled(difficulty.safeMaxVx, tuning.safeSpeedPercent),
    startX: LANDER.WORLD_WIDTH * (fromLeft ? 0.22 : 0.78),
    startVx: fromLeft ? LANDER.START_VX : -LANDER.START_VX,
    stars: makeStars(rng),
  };
}

// ── Oracle pilot ─────────────────────────────────────────────────────────────

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

function nearestPad(config: LanderConfig, x: number): { readonly cx: number; readonly y: number } {
  const centers = config.pads.map((pad) => ({ cx: (pad.x1 + pad.x2) / 2, y: pad.y }));
  return centers.reduce(
    (best, c) => (Math.abs(c.cx - x) < Math.abs(best.cx - x) ? c : best),
    centers[0]
  );
}

function ridgeBetween(config: LanderConfig, from: number, to: number): number {
  const lo = Math.min(from, to) - LANDER.PROBE_HALF_WIDTH - 20 * MILLI;
  const hi = Math.max(from, to) + LANDER.PROBE_HALF_WIDTH + 20 * MILLI;
  const heights = config.terrain.filter((_, i) => i * STEP_X >= lo && i * STEP_X <= hi);
  return Math.min(...heights);
}

/** The thrusters a steady pilot holds this step: line up with the nearest pad, then settle onto it. */
function pilotInput(config: LanderConfig, state: LanderSimState): LanderInput {
  const pad = nearestPad(config, state.x);
  const dx = (pad.cx - state.x) / MILLI;
  const vx = state.vx / MILLI;
  const aligned = Math.abs(dx) < 14 && Math.abs(vx) < 3;
  const gateY = aligned ? pad.y : ridgeBetween(config, state.x, pad.cx) - 25 * MILLI;
  const feetY = state.y + LANDER.PROBE_FOOT_OFFSET;
  const gapMeters = Math.max(0, (gateY - feetY) / MILLI / LANDER.UNITS_PER_METER);
  const vyLimit = Math.min((config.safeMaxVy / MILLI) * 0.7, 1 + 2.5 * Math.sqrt(gapMeters));
  const desiredVx = clamp(dx * 0.05, 5);
  return {
    left: vx > desiredVx + 0.5 ? 1 : 0,
    right: vx < desiredVx - 0.5 ? 1 : 0,
    up: state.vy / MILLI > vyLimit ? 1 : 0,
  };
}

const sameThrust = (a: LanderInput, b: LanderInput) =>
  a.left === b.left && a.right === b.right && a.up === b.up;

/** The inputs that fly the probe onto a pad: one event per change of held thrusters. */
export function planLanding(config: LanderConfig): readonly PlannedInput<LanderInput>[] {
  let state = LANDER_SIM.init(config);
  let plan: readonly PlannedInput<LanderInput>[] = [];
  while (!LANDER_SIM.isTerminal(state)) {
    const input = pilotInput(config, state);
    if (!sameThrust(input, state)) plan = [...plan, { step: state.step, input }];
    state = LANDER_SIM.step(config, state, input);
  }
  return plan;
}

// ── Outcomes ─────────────────────────────────────────────────────────────────

function selectedBody(state: GameState): CelestialBody | undefined {
  return lookup(state.universeBodies, state.currentLocationId)?.find(
    (body) => body.id === state.selectedBodyId
  );
}

/** The attempt counts against the selected body, with the profile its course is built from. */
function landerEntry(state: GameState): MinigameEntry {
  const body = selectedBody(state);
  const bodyId = body?.id ?? state.selectedBodyId ?? state.currentLocationId;
  const profile: LanderProfile = { kind: body?.kind ?? 'planet', safety: body?.safety ?? 'Safe' };
  return {
    context: landerContext(bodyId, profile),
    subject: bodyId,
    course: landerCourse(profile),
  };
}

/** A landing needs a body to land on, from orbit or the approach. */
function landerStartable(state: GameState): boolean {
  const inOrbit = state.gamePhase === 'ORBITING_BODY' || state.gamePhase === 'LANDING_APPROACH';
  return inOrbit && state.selectedBodyId !== null;
}

export const LANDER_BINDING = bindMinigame({
  kind: 'MINING_PROBE_LANDER',
  phase: 'MINIGAME',
  assistThreshold: LANDER.D100_SUCCESS_THRESHOLD,
  archetype: 'GATE',
  triggers: ['BODY_LANDING'],
  traits: { cadence: 'IDLE', onBody: true, routeLocked: false, inTransitFamily: false },
  entry: landerEntry,
  presentation: {
    title: 'Mining Probe Lander',
    log: {
      category: 'exploration',
      entered: 'Probe released over {body}',
      won: 'Landed the probe on {body}',
      lost: 'The probe crashed on landing',
      assistWon: 'the probe landed',
      assistLost: 'the probe was lost',
    },
  },
  startable: landerStartable,
  sim: LANDER_SIM,
  params: LANDER_PARAMS,
  configFor: landerConfigFor,
  solve: planLanding,
  outcomes: {
    win: [
      { kind: 'RETURN_TO', phase: 'LANDED_MINING' },
      { kind: 'MILESTONE', counter: 'safeLandingsCount' },
      { kind: 'DEFAULT_MINING_ELEMENT' },
    ],
    lose: [
      { kind: 'RETURN_TO', phase: 'ORBITING_BODY' },
      {
        kind: 'ENERGY_BY_SAFETY',
        delta: {
          Safe: -LANDER.FAILURE_ENERGY_COST.Safe,
          Unsafe: -LANDER.FAILURE_ENERGY_COST.Unsafe,
        },
      },
    ],
  },
});
