import type { GameState } from '@/engine/gameStateMachine.types';
import { beginMinigame } from '@/engine/gameStateMachine.minigames';
import { registryOf } from '@/engine/engineEnv';
import { MINIGAME_DEFS } from '@/minigames';
import { gameReducer } from '@/game/gameReducer';

const ENV = { minigames: registryOf(MINIGAME_DEFS) };

/** Submit a winning Signal Jammer log so the ambush ends in the player's favour. */
export function winAmbush(state: GameState): GameState {
  if (state.gamePhase !== 'MINIGAME') return state;
  const live = state.minigames.active ? state : beginMinigame(ENV, state, 'SIGNAL_JAMMER');
  const { active } = live.minigames;
  if (!active) return state;
  const log = MINIGAME_DEFS[active.kind].solve(active.key, active);
  const held = gameReducer(live, { type: 'MINIGAME_SUBMIT', payload: { log } });
  return gameReducer(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
}
