import { gameReducer } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';

/** Tap Evasive Maneuvers at full combo until the ambush ends (the player wins the tug-of-war). */
export function winAmbush(state: GameState): GameState {
  let next = state;
  for (let taps = 0; taps < 50 && next.gamePhase === 'PIRATE_ENCOUNTER'; taps += 1) {
    next = gameReducer(next, { type: 'EVASIVE_MANEUVERS', payload: { comboTier: 10 } });
  }
  return next;
}
