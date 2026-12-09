import { gameReducer } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { beginMinigame } from '@/engine/gameStateMachine.minigames';
import { registryOf } from '@/engine/engineEnv';
import { MINIGAMES } from '@/engine/minigames/registry';

const ENV = { minigames: registryOf(MINIGAMES) };

/** Submit a winning Signal Jammer log so the ambush ends in the player's favour. */
export function winAmbush(state: GameState): GameState {
  if (state.gamePhase !== 'PIRATE_ENCOUNTER') return state;
  const live = state.minigames.active ? state : beginMinigame(ENV, state, 'SIGNAL_JAMMER');
  const { active } = live.minigames;
  if (!active) return state;
  const log = MINIGAMES[active.kind].solve(active.key);
  return gameReducer(live, { type: 'MINIGAME_SUBMIT', payload: { log } });
}
