/** Signal Jammer's seeded config and its binding into the minigame framework. */
import { createScopedRng, randomIntInclusive, type SeededRng } from '@/engine/codexNaming';
import { SIGNAL_JAMMER } from './constants';
import { resolveParams } from '@/engine/minigames/params';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { Params } from '@/engine/minigames/minigame.types';
import { SIGNAL_JAMMER_PARAMS } from './params';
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

const DEFAULT_PARAMS = resolveParams(SIGNAL_JAMMER_PARAMS);

/** The carrier wave of the attempt identified by `key`, under `params` (the defaults when absent). */
export function jammerConfigFor(key: string, params: Params = DEFAULT_PARAMS): JammerConfig {
  const rng = createScopedRng(key, WAVE_SALT);
  return {
    wave: {
      frequencyTenths: drawOnGrid(rng, JAMMER_AXES.frequency),
      periodMs: drawOnGrid(rng, JAMMER_AXES.period),
    },
    tolerancePercent: resolveParams(SIGNAL_JAMMER_PARAMS, params).tolerancePercent,
  };
}

/** The pirates can only ambush a ship that is flying a hop. */
const jammerStartable = (state: GameState): boolean =>
  state.gamePhase === 'IN_TRANSIT' && state.activeHop !== null;

export const SIGNAL_JAMMER_BINDING = bindMinigame({
  kind: 'SIGNAL_JAMMER',
  phase: 'PIRATE_ENCOUNTER',
  assistThreshold: SIGNAL_JAMMER.D100_SUCCESS_THRESHOLD,
  archetype: 'INTERRUPT',
  triggers: ['LANE_AMBUSH'],
  traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: true },
  startable: jammerStartable,
  sim: SIGNAL_JAMMER_SIM,
  params: SIGNAL_JAMMER_PARAMS,
  configFor: jammerConfigFor,
  solve: (config) => [{ step: 0, input: config.wave }],
  onWin: (state) => ({
    ...state,
    gamePhase: 'IN_TRANSIT',
    milestones: bumpMilestone(state.milestones, 'piratesEvadedCount'),
  }),
  onLose: (state) => ({ ...state, gamePhase: 'PIRATE_LOSS' }),
});
