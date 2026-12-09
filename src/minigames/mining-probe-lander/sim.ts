/**
 * Mining Probe Lander as an extended state machine. Modes: FLYING until touchdown (LANDED, a
 * win), a crash (one mode per cause) or TIMED_OUT. Integer-only, so every engine agrees.
 * Held thrust lives in the state: an input is logged only when a thruster is pressed or released.
 */
import { MINIGAME } from '@/engine/constants';
import { LANDER } from './constants';
import type { MinigameSim } from '@/engine/minigames/minigame.sim.types';
import type { MinigameTransition } from '@/engine/minigames/minigame.types';
import type { LanderConfig, LanderInput, LanderMode, LanderSimState, LanderThrust } from './types';

const SEGMENT_WIDTH = LANDER.WORLD_WIDTH / LANDER.SEGMENTS;
/** Converts mm/s to milli-units per step: UNITS_PER_METER / STEPS_PER_SECOND = 11 / 300. */
const POSITION_NUMERATOR = 11;
const POSITION_DENOMINATOR = 300;

/** `numerator / denominator` rounded to an integer, never negative zero. */
function roundDiv(numerator: number, denominator: number): number {
  return Math.round(numerator / denominator) + 0;
}

/** Surface height (milli-units) at world x, interpolated between terrain points. */
export function terrainYAt(config: LanderConfig, x: number): number {
  const last = config.terrain.length - 1;
  if (x <= 0) return config.terrain[0];
  if (x >= LANDER.WORLD_WIDTH) return config.terrain[last];
  const index = Math.min(last - 1, Math.floor(x / SEGMENT_WIDTH));
  const rise = config.terrain[index + 1] - config.terrain[index];
  return config.terrain[index] + roundDiv((x - index * SEGMENT_WIDTH) * rise, SEGMENT_WIDTH);
}

/** Whole metres between the landing feet and the ground below the probe. */
export function landerAltitudeMeters(config: LanderConfig, state: LanderSimState): number {
  const gap = terrainYAt(config, state.x) - (state.y + LANDER.PROBE_FOOT_OFFSET);
  return Math.max(0, Math.round(gap / 1000 / LANDER.UNITS_PER_METER));
}

function initLander(config: LanderConfig): LanderSimState {
  return {
    mode: 'FLYING',
    step: 0,
    x: config.startX,
    y: LANDER.START_Y,
    vx: config.startVx,
    vy: LANDER.START_VY,
    fuel: LANDER.FUEL_FULL,
    left: 0,
    right: 0,
    up: 0,
  };
}

interface Burn {
  readonly side: number;
  readonly main: boolean;
}

function burnOf(state: LanderSimState): Burn {
  const fueled = state.fuel > 0;
  const left = fueled && state.left === 1;
  const right = fueled && state.right === 1;
  return { side: left === right ? 0 : left ? -1 : 1, main: fueled && state.up === 1 };
}

function fly(config: LanderConfig, state: LanderSimState): LanderSimState {
  const { side, main } = burnOf(state);
  const burn = (main ? LANDER.MAIN_BURN_STEP : 0) + (side === 0 ? 0 : LANDER.SIDE_BURN_STEP);
  const vx = state.vx + side * LANDER.SIDE_ACCEL_STEP;
  const vy = state.vy + config.gravityStep - (main ? LANDER.MAIN_ACCEL_STEP : 0);
  const moved = {
    ...state,
    step: state.step + 1,
    fuel: Math.max(0, state.fuel - burn),
    vx,
    vy,
    x: state.x + roundDiv(vx * POSITION_NUMERATOR, POSITION_DENOMINATOR),
    y: state.y + roundDiv(vy * POSITION_NUMERATOR, POSITION_DENOMINATOR),
  };
  return moved.y < LANDER.CEILING_Y
    ? { ...moved, y: LANDER.CEILING_Y, vy: Math.max(0, moved.vy) }
    : moved;
}

function crashMode(config: LanderConfig, state: LanderSimState, onPad: boolean): LanderMode {
  const fastV = state.vy > config.safeMaxVy;
  const fastH = Math.abs(state.vx) > config.safeMaxVx;
  if (fastV && fastH) return 'CRASHED_IMPACT_DRIFT';
  if (fastV) return 'CRASHED_IMPACT';
  if (fastH) return 'CRASHED_DRIFT';
  return onPad ? 'LANDED' : 'CRASHED_UNEVEN';
}

function touchDown(config: LanderConfig, state: LanderSimState): LanderSimState {
  const left = state.x - LANDER.PROBE_HALF_WIDTH;
  const right = state.x + LANDER.PROBE_HALF_WIDTH;
  const ground = Math.min(
    terrainYAt(config, left),
    terrainYAt(config, state.x),
    terrainYAt(config, right)
  );
  if (state.y + LANDER.PROBE_FOOT_OFFSET < ground) return state;
  const onPad = config.pads.some(
    (pad) =>
      left >= pad.x1 - LANDER.PAD_EDGE_TOLERANCE && right <= pad.x2 + LANDER.PAD_EDGE_TOLERANCE
  );
  return {
    ...state,
    y: ground - LANDER.PROBE_FOOT_OFFSET,
    mode: crashMode(config, state, onPad),
  };
}

function stepFlying(
  config: LanderConfig,
  state: LanderSimState,
  input: LanderInput | null
): LanderSimState {
  const moved = fly(config, input ? { ...state, ...input } : state);
  const outOfRange =
    moved.x < LANDER.PROBE_HALF_WIDTH || moved.x > LANDER.WORLD_WIDTH - LANDER.PROBE_HALF_WIDTH;
  if (outOfRange) return { ...moved, mode: 'CRASHED_OUT_OF_RANGE' };
  const landed = touchDown(config, moved);
  if (landed.mode === 'FLYING' && landed.step >= LANDER_MAX_STEPS) {
    return { ...landed, mode: 'TIMED_OUT' };
  }
  return landed;
}

export const LANDER_MAX_STEPS = LANDER.MAX_STEPS;

const TRANSITIONS: readonly MinigameTransition[] = [
  { from: 'FLYING', to: 'FLYING', on: 'step' },
  { from: 'FLYING', to: 'LANDED', on: 'soft touchdown on a pad' },
  { from: 'FLYING', to: 'CRASHED_IMPACT', on: 'touchdown too fast downward' },
  { from: 'FLYING', to: 'CRASHED_DRIFT', on: 'touchdown too fast sideways' },
  { from: 'FLYING', to: 'CRASHED_IMPACT_DRIFT', on: 'touchdown too fast both ways' },
  { from: 'FLYING', to: 'CRASHED_UNEVEN', on: 'touchdown off a pad' },
  { from: 'FLYING', to: 'CRASHED_OUT_OF_RANGE', on: 'left the landing zone' },
  { from: 'FLYING', to: 'TIMED_OUT', on: 'flight window closed' },
];

const isFlag = (value: number): boolean => value === 0 || value === 1;

function decodeInput(raw: readonly number[]): LanderInput | null {
  const [left, right, up] = raw;
  if (raw.length !== 3 || !isFlag(left) || !isFlag(right) || !isFlag(up)) return null;
  return { left, right, up };
}

export const LANDER_SIM: MinigameSim<LanderConfig, LanderSimState, LanderInput> = {
  maxSteps: LANDER_MAX_STEPS,
  inputBudget: { maxEvents: MINIGAME.MAX_LOG_EVENTS, arity: 3 },
  transitions: TRANSITIONS,
  init: initLander,
  step: (config, state, input) =>
    state.mode === 'FLYING' ? stepFlying(config, state, input) : state,
  isTerminal: (state) => state.mode !== 'FLYING',
  isWin: (state) => state.mode === 'LANDED',
  decodeInput,
  encodeInput: ({ left, right, up }: LanderThrust) => [left, right, up],
};
