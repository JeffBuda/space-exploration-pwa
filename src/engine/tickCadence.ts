import { TICK_CADENCE_MS } from './constants';
import type { GameState } from './gameStateMachine.types';
import { traitsOf } from './phaseTraits';

const isIdleScan = (state: GameState): boolean =>
  state.gamePhase === 'ORBITING_BODY' && state.scanRemainingSeconds <= 0;

/** Milliseconds between `TICK` actions that this state needs. */
export function tickCadenceMs(state: GameState): number {
  const cadence = isIdleScan(state) ? 'IDLE' : traitsOf(state).cadence;
  return TICK_CADENCE_MS[cadence];
}
