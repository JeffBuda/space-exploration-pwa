import { TICK_CADENCE_MS } from './constants';
import type { GameState } from './gameStateMachine.types';
import { traitsOf } from './phaseTraits';

/** Milliseconds between `TICK` actions that this state needs. */
export function tickCadenceMs(state: GameState): number {
  return TICK_CADENCE_MS[traitsOf(state).cadence];
}
