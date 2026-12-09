/** Signal Jammer's seeded config and its binding into the minigame framework. */
import { createScopedRng, randomIntInclusive, type SeededRng } from '@/engine/codexNaming';
import { SIGNAL_JAMMER } from './constants';
import { bumpMilestone } from '@/engine/milestoneTracker';
import { bindMinigame } from '@/engine/minigames/bind';
import { JAMMER_AXES, SIGNAL_JAMMER_SIM } from './sim';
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

/** The carrier wave of the attempt identified by `key`. */
export function jammerConfigFor(key: string): JammerConfig {
  const rng = createScopedRng(key, WAVE_SALT);
  return {
    wave: {
      frequencyTenths: drawOnGrid(rng, JAMMER_AXES.frequency),
      periodMs: drawOnGrid(rng, JAMMER_AXES.period),
    },
  };
}

export const SIGNAL_JAMMER_BINDING = bindMinigame({
  kind: 'SIGNAL_JAMMER',
  phase: 'PIRATE_ENCOUNTER',
  assistThreshold: SIGNAL_JAMMER.D100_SUCCESS_THRESHOLD,
  sim: SIGNAL_JAMMER_SIM,
  configFor: jammerConfigFor,
  solve: (config) => [{ step: 0, input: config.wave }],
  onWin: (state) => ({
    ...state,
    gamePhase: 'IN_TRANSIT',
    milestones: bumpMilestone(state.milestones, 'piratesEvadedCount'),
  }),
  onLose: (state) => ({ ...state, gamePhase: 'PIRATE_LOSS' }),
});
