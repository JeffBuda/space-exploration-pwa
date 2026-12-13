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
  amplitude: {
    min: SIGNAL_JAMMER.AMPLITUDE_PERCENT.MIN,
    max: SIGNAL_JAMMER.AMPLITUDE_PERCENT.MAX,
    step: SIGNAL_JAMMER.AMPLITUDE_PERCENT.STEP,
    targetMin: SIGNAL_JAMMER.AMPLITUDE_PERCENT.TARGET_MIN,
    targetMax: SIGNAL_JAMMER.AMPLITUDE_PERCENT.TARGET_MAX,
  },
} as const;

/** The static ceiling: the longest window a run can be tuned to. A run's own window is in its config. */
export const JAMMER_MAX_STEPS = SIGNAL_JAMMER.DURATION_SECONDS.MAX * MINIGAME.STEPS_PER_SECOND;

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
  if (!tuning.engaged) return { frequency: false, amplitude: false };
  return {
    frequency: isWithinTolerance(tuning.frequencyTenths, wave.frequencyTenths, tolerancePercent),
    amplitude: isWithinTolerance(tuning.amplitudePercent, wave.amplitudePercent, tolerancePercent),
  };
}

function initJammer(): JammerSimState {
  return {
    mode: 'TUNING',
    step: 0,
    engaged: false,
    frequencyTenths: JAMMER_AXES.frequency.min,
    amplitudePercent: JAMMER_AXES.amplitude.min,
  };
}

function retune(state: JammerSimState, input: JammerInput, config: JammerConfig): JammerSimState {
  return {
    ...state,
    engaged: true,
    frequencyTenths: snapAxis(input.frequencyTenths, {
      ...JAMMER_AXES.frequency,
      step: config.frequencyStepTenths,
    }),
    amplitudePercent: snapAxis(input.amplitudePercent, {
      ...JAMMER_AXES.amplitude,
      step: config.amplitudeStepPercent,
    }),
  };
}

function stepTuning(
  config: JammerConfig,
  state: JammerSimState,
  input: JammerInput | null
): JammerSimState {
  const tuned = input ? retune(state, input, config) : state;
  const step = state.step + 1;
  const locks = jammerLocks(config.wave, tuned, config.tolerancePercent);
  if (locks.frequency && locks.amplitude) return { ...tuned, step, mode: 'JAMMED' };
  if (step >= config.windowSteps) return { ...tuned, step, mode: 'TIMED_OUT' };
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
  const [frequencyTenths, amplitudePercent] = raw;
  if (
    raw.length !== 2 ||
    !Number.isInteger(frequencyTenths) ||
    !Number.isInteger(amplitudePercent)
  ) {
    return null;
  }
  return { frequencyTenths, amplitudePercent };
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
  encodeInput: (input) => [input.frequencyTenths, input.amplitudePercent],
};
