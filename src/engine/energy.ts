import { GAME_CONSTANTS } from './constants';
import type { GameState } from './gameStateMachine.types';

export const SECONDS_PER_ENERGY = 60 / GAME_CONSTANTS.PASSIVE_SOLAR_REGEN_PER_MIN;

/** Game seconds until energy is full. Solar regeneration runs in every phase. */
export function timeToFullEnergySeconds(
  state: Pick<GameState, 'currentEnergy' | 'maxEnergy'>
): number {
  const missing = Math.max(0, state.maxEnergy - state.currentEnergy);
  return missing * SECONDS_PER_ENERGY;
}
