/** Signal Jammer's seeded config: the carrier wave of an attempt, the window and the dial steps. */
import { createScopedRng, randomIntInclusive, type SeededRng } from '@/engine/codexNaming';
import { MINIGAME } from '@/engine/constants';
import { resolveParams } from '@/engine/minigames/params';
import type { Params } from '@/engine/minigames/minigame.types';
import { SIGNAL_JAMMER_PARAMS } from './params';
import { JAMMER_AXES } from './sim';
import type { JammerConfig } from './types';

const WAVE_SALT = 401;

interface TargetAxis {
  readonly targetMin: number;
  readonly targetMax: number;
  readonly step: number;
}

function drawOnGrid(rng: SeededRng, axis: TargetAxis): number {
  const steps = Math.round((axis.targetMax - axis.targetMin) / axis.step);
  return axis.targetMin + randomIntInclusive(rng, 0, steps) * axis.step;
}

const DEFAULT_PARAMS = resolveParams(SIGNAL_JAMMER_PARAMS);

/** The carrier wave of the attempt identified by `key`, under `params` (the defaults when absent). */
export function jammerConfigFor(key: string, params: Params = DEFAULT_PARAMS): JammerConfig {
  const resolved = resolveParams(SIGNAL_JAMMER_PARAMS, params);
  const rng = createScopedRng(key, WAVE_SALT);
  return {
    wave: {
      frequencyTenths: drawOnGrid(rng, {
        ...JAMMER_AXES.frequency,
        step: resolved.frequencyStepTenths,
        targetMax: resolved.frequencyTargetMaxTenths,
      }),
      amplitudePercent: drawOnGrid(rng, {
        ...JAMMER_AXES.amplitude,
        step: resolved.amplitudeStepPercent,
        targetMax: resolved.amplitudeTargetMaxPercent,
      }),
    },
    tolerancePercent: resolved.tolerancePercent,
    windowSteps: resolved.durationSeconds * MINIGAME.STEPS_PER_SECOND,
    frequencyStepTenths: resolved.frequencyStepTenths,
    amplitudeStepPercent: resolved.amplitudeStepPercent,
  };
}
