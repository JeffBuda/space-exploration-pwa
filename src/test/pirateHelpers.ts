import { gameReducer } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { currentJammerRound } from '@/engine/signalJammer';

/** Tune the jammer onto the pirates' carrier so the ambush ends in the player's favour. */
export function winAmbush(state: GameState): GameState {
  if (state.gamePhase !== 'PIRATE_ENCOUNTER') return state;
  const { wave } = currentJammerRound(state);
  return gameReducer(state, { type: 'SET_JAMMER_TUNING', payload: wave });
}
