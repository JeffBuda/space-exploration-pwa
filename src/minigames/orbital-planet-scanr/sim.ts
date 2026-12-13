/**
 * Orbital Planet Scanr as an extended state machine. Modes: SCANNING, then WON (full resolution
 * reached) or LOST (the window clock ran out first). Integer-only, so every engine agrees.
 */
import { MINIGAME } from '@/engine/constants';
import type { MinigameTransition } from '@/engine/minigames/minigame.types';
import type { MinigameSim } from '@/engine/minigames/minigame.sim.types';
import { ORBITAL_PLANET_SCANR } from './constants';
import type {
  OrbitalPlanetScanrConfig,
  OrbitalPlanetScanrInput,
  OrbitalPlanetScanrSimState,
} from './types';

/** The static ceiling: the longest window a run can be tuned to. A run's own window is in its config. */
export const ORBITAL_PLANET_SCANR_MAX_STEPS =
  ORBITAL_PLANET_SCANR.DURATION_SECONDS.MAX * MINIGAME.STEPS_PER_SECOND;

function stepScanning(
  config: OrbitalPlanetScanrConfig,
  state: OrbitalPlanetScanrSimState,
  input: OrbitalPlanetScanrInput | null
): OrbitalPlanetScanrSimState {
  const counted = input !== null && state.step >= state.readyAt;
  const scanProgress = state.scanProgress + (counted ? 1 : 0);
  const readyAt = counted ? state.step + config.scanGapSteps : state.readyAt;
  const step = state.step + 1;
  if (scanProgress >= config.targetResolutionSteps) {
    return { mode: 'WON', step, scanProgress, readyAt };
  }
  if (step >= config.windowSteps) return { mode: 'LOST', step, scanProgress, readyAt };
  return { mode: 'SCANNING', step, scanProgress, readyAt };
}

function stepOrbitalPlanetScanr(
  config: OrbitalPlanetScanrConfig,
  state: OrbitalPlanetScanrSimState,
  input: OrbitalPlanetScanrInput | null
): OrbitalPlanetScanrSimState {
  switch (state.mode) {
    case 'SCANNING':
      return stepScanning(config, state, input);
    case 'WON':
    case 'LOST':
      return state;
  }
}

const TRANSITIONS: readonly MinigameTransition[] = [
  { from: 'SCANNING', to: 'SCANNING', on: 'step' },
  { from: 'SCANNING', to: 'WON', on: 'full resolution' },
  { from: 'SCANNING', to: 'LOST', on: 'timeout' },
];

export const ORBITAL_PLANET_SCANR_SIM: MinigameSim<
  OrbitalPlanetScanrConfig,
  OrbitalPlanetScanrSimState,
  OrbitalPlanetScanrInput
> = {
  maxSteps: ORBITAL_PLANET_SCANR_MAX_STEPS,
  inputBudget: { maxEvents: MINIGAME.MAX_LOG_EVENTS, arity: 1 },
  transitions: TRANSITIONS,
  init: () => ({ mode: 'SCANNING', step: 0, scanProgress: 0, readyAt: 0 }),
  step: stepOrbitalPlanetScanr,
  isTerminal: (state) => state.mode !== 'SCANNING',
  isWin: (state) => state.mode === 'WON',
  decodeInput: (raw) => (raw.length === 1 && raw[0] === 1 ? 'SCAN' : null),
  encodeInput: () => [1],
};
