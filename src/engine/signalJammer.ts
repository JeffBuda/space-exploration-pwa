/**
 * Signal Jammer rules (pure): the seeded carrier wave, the tolerance check, the d100 skip roll.
 * Randomness comes only from `originalSeed`, the lane and the ambush counter, so a replay of
 * the same run meets the same wave and rolls the same d100.
 */
import { snapToStep } from '@/lib/snapToStep';
import { createScopedRng, randomIntInclusive, type SeededRng } from './codexNaming';
import { SIGNAL_JAMMER } from './constants';
import type { GameState } from './gameStateMachine.types';
import type {
  D100SkipRoll,
  EnemyWaveSpec,
  JammerLocks,
  JammerRound,
  JammerTuning,
  PirateAmbushState,
} from './signalJammer.types';

export const INITIAL_PIRATE_AMBUSH: PirateAmbushState = {
  ambushCount: 0,
  jammer: null,
  lastRoll: null,
};

/** Float slack so a value exactly on the tolerance edge (1.1 vs 1.0) still counts. */
const EDGE_EPSILON = 1e-9;

interface Axis {
  readonly MIN: number;
  readonly MAX: number;
  readonly STEP: number;
}

const IDLE_TUNING: JammerTuning = {
  frequencyHz: SIGNAL_JAMMER.FREQUENCY_HZ.MIN,
  periodMs: SIGNAL_JAMMER.PERIOD_MS.MIN,
  engaged: false,
};

function ambushKey(state: GameState): string {
  const hop = state.activeHop;
  const lane = hop ? `${hop.fromNodeId}>${hop.toNodeId}` : state.currentLocationId;
  return `${state.originalSeed}::pirate-ambush::${lane}::${state.pirates.ambushCount}`;
}

function drawOnGrid(rng: SeededRng, min: number, max: number, step: number): number {
  const steps = Math.round((max - min) / step);
  return snapToStep(min + randomIntInclusive(rng, 0, steps) * step, min, max, step);
}

/** The carrier wave of the current ambush. */
export function createEnemyWaveSpec(state: GameState): EnemyWaveSpec {
  const rng = createScopedRng(ambushKey(state), 401);
  const { FREQUENCY_HZ: freq, PERIOD_MS: period } = SIGNAL_JAMMER;
  return {
    frequencyHz: drawOnGrid(rng, freq.TARGET_MIN, freq.TARGET_MAX, freq.STEP),
    periodMs: drawOnGrid(rng, period.TARGET_MIN, period.TARGET_MAX, period.STEP),
  };
}

/** A fresh round: the seeded carrier, a flat jammer, the full time window. */
export function createJammerRound(state: GameState): JammerRound {
  return {
    wave: createEnemyWaveSpec(state),
    tuning: IDLE_TUNING,
    remainingSeconds: SIGNAL_JAMMER.DURATION_SECONDS,
  };
}

/** The live round, or a fresh one when a save or fixture reached the encounter without it. */
export function currentJammerRound(state: GameState): JammerRound {
  return state.pirates.jammer ?? createJammerRound(state);
}

/** The d100 skip roll of the current ambush: 1..100, fixed for a given seed, lane and ambush. */
export function computeD100Roll(state: GameState): D100SkipRoll {
  const rng = createScopedRng(ambushKey(state), 907);
  const roll = randomIntInclusive(rng, 1, 100);
  const threshold = SIGNAL_JAMMER.D100_SUCCESS_THRESHOLD;
  return { roll, threshold, succeeded: roll >= threshold };
}

/** True when `value` is within the jammer tolerance of a positive `target`. */
export function isWithinTolerance(value: number, target: number): boolean {
  if (target <= 0) return false;
  return Math.abs(value - target) / target <= SIGNAL_JAMMER.TOLERANCE + EDGE_EPSILON;
}

/** Per-axis lock state; nothing locks while the jammer is still flat. */
export function jammerLocks(wave: EnemyWaveSpec, tuning: JammerTuning): JammerLocks {
  if (!tuning.engaged) return { frequency: false, period: false };
  return {
    frequency: isWithinTolerance(tuning.frequencyHz, wave.frequencyHz),
    period: isWithinTolerance(tuning.periodMs, wave.periodMs),
  };
}

/** True when the jammer is engaged and both axes are within tolerance. */
export function isSignalJammed(wave: EnemyWaveSpec, tuning: JammerTuning): boolean {
  const locks = jammerLocks(wave, tuning);
  return locks.frequency && locks.period;
}

function snapAxis(value: number, axis: Axis): number {
  return snapToStep(value, axis.MIN, axis.MAX, axis.STEP);
}

/** `tuning` with the given axes moved (clamped and snapped to the slider grid) and engaged. */
export function retune(tuning: JammerTuning, change: Partial<EnemyWaveSpec>): JammerTuning {
  return {
    frequencyHz: snapAxis(change.frequencyHz ?? tuning.frequencyHz, SIGNAL_JAMMER.FREQUENCY_HZ),
    periodMs: snapAxis(change.periodMs ?? tuning.periodMs, SIGNAL_JAMMER.PERIOD_MS),
    engaged: true,
  };
}
