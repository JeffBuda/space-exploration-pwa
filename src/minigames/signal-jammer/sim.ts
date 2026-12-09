/**
 * Signal Jammer as an extended state machine. Modes: TUNING (running) → JAMMED (both axes
 * locked: a win) or TIMED_OUT (the window closed). Integer-only, so every engine agrees.
 */
import { MINIGAME } from '@/engine/constants';
import { SIGNAL_JAMMER } from './constants';
import type { MinigameTransition } from '@/engine/minigames/minigame.types';
import type { MinigameSim } from '@/engine/minigames/minigame.sim.types';
import type { JammerConfig, JammerInput, JammerLocks, JammerSimState, JammerWave } from './types';

const toTenths = (hz: number): number => Math.round(hz * 10);

export const JAMMER_AXES = {
  frequency: {
    min: toTenths(SIGNAL_JAMMER.FREQUENCY_HZ.MIN),
    max: toTenths(SIGNAL_JAMMER.FREQUENCY_HZ.MAX),
    step: toTenths(SIGNAL_JAMMER.FREQUENCY_HZ.STEP),
    targetMin: toTenths(SIGNAL_JAMMER.FREQUENCY_HZ.TARGET_MIN),
    targetMax: toTenths(SIGNAL_JAMMER.FREQUENCY_HZ.TARGET_MAX),
  },
  period: {
    min: SIGNAL_JAMMER.PERIOD_MS.MIN,
    max: SIGNAL_JAMMER.PERIOD_MS.MAX,
    step: SIGNAL_JAMMER.PERIOD_MS.STEP,
    targetMin: SIGNAL_JAMMER.PERIOD_MS.TARGET_MIN,
    targetMax: SIGNAL_JAMMER.PERIOD_MS.TARGET_MAX,
  },
} as const;

export const JAMMER_MAX_STEPS = SIGNAL_JAMMER.DURATION_SECONDS * MINIGAME.STEPS_PER_SECOND;

interface Axis {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** `value` clamped to the axis and rounded to its grid. */
export function snapAxis(value: number, axis: Axis): number {
  const clamped = Math.min(axis.max, Math.max(axis.min, value));
  return axis.min + Math.round((clamped - axis.min) / axis.step) * axis.step;
}

/** True when `value` is within `tolerancePercent` of a positive `target`. */
export function isWithinTolerance(
  value: number,
  target: number,
  tolerancePercent: number
): boolean {
  return target > 0 && Math.abs(value - target) * 100 <= target * tolerancePercent;
}

/** Per-axis lock state; nothing locks while the jammer is still flat. */
export function jammerLocks(
  wave: JammerWave,
  tuning: JammerWave & { readonly engaged: boolean },
  tolerancePercent: number
): JammerLocks {
  if (!tuning.engaged) return { frequency: false, period: false };
  return {
    frequency: isWithinTolerance(tuning.frequencyTenths, wave.frequencyTenths, tolerancePercent),
    period: isWithinTolerance(tuning.periodMs, wave.periodMs, tolerancePercent),
  };
}

function initJammer(): JammerSimState {
  return {
    mode: 'TUNING',
    step: 0,
    engaged: false,
    frequencyTenths: JAMMER_AXES.frequency.min,
    periodMs: JAMMER_AXES.period.min,
  };
}

function retune(state: JammerSimState, input: JammerInput): JammerSimState {
  return {
    ...state,
    engaged: true,
    frequencyTenths: snapAxis(input.frequencyTenths, JAMMER_AXES.frequency),
    periodMs: snapAxis(input.periodMs, JAMMER_AXES.period),
  };
}

function stepTuning(
  config: JammerConfig,
  state: JammerSimState,
  input: JammerInput | null
): JammerSimState {
  const tuned = input ? retune(state, input) : state;
  const step = state.step + 1;
  const locks = jammerLocks(config.wave, tuned, config.tolerancePercent);
  if (locks.frequency && locks.period) return { ...tuned, step, mode: 'JAMMED' };
  if (step >= JAMMER_MAX_STEPS) return { ...tuned, step, mode: 'TIMED_OUT' };
  return { ...tuned, step };
}

function stepJammer(
  config: JammerConfig,
  state: JammerSimState,
  input: JammerInput | null
): JammerSimState {
  switch (state.mode) {
    case 'TUNING':
      return stepTuning(config, state, input);
    case 'JAMMED':
    case 'TIMED_OUT':
      return state;
  }
}

const TRANSITIONS: readonly MinigameTransition[] = [
  { from: 'TUNING', to: 'TUNING', on: 'step' },
  { from: 'TUNING', to: 'JAMMED', on: 'both axes locked' },
  { from: 'TUNING', to: 'TIMED_OUT', on: 'window closed' },
];

function decodeInput(raw: readonly number[]): JammerInput | null {
  const [frequencyTenths, periodMs] = raw;
  if (raw.length !== 2 || !Number.isInteger(frequencyTenths) || !Number.isInteger(periodMs)) {
    return null;
  }
  return { frequencyTenths, periodMs };
}

export const SIGNAL_JAMMER_SIM: MinigameSim<JammerConfig, JammerSimState, JammerInput> = {
  maxSteps: JAMMER_MAX_STEPS,
  inputBudget: { maxEvents: MINIGAME.MAX_LOG_EVENTS, arity: 2 },
  transitions: TRANSITIONS,
  init: initJammer,
  step: stepJammer,
  isTerminal: (state) => state.mode !== 'TUNING',
  isWin: (state) => state.mode === 'JAMMED',
  decodeInput,
  encodeInput: (input) => [input.frequencyTenths, input.periodMs],
};
