import { handleAdvanceMining } from '@/engine/gameStateMachine.orbits';
import type { GameState } from '@/engine/gameStateMachine.types';

/** Credit mined units the way the engine's own mining timer does (there is no action for it). */
export function mineUnits(
  state: GameState,
  elementSymbol: string,
  units: number,
  atomicNumber: number
): GameState {
  return handleAdvanceMining(state, { elementSymbol, units, atomicNumber });
}
