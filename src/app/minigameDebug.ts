import type { GameState } from '@/engine/gameStateMachine';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { minigameDebugGames } from '@/game/minigameDebugGames';
import { prepareMinigameLogExport } from '@/game/minigameLogs';
import type { MinigameDebugProps } from '@/lib/minigameDebug.types';

/** The Debug tab's Minigames section: the games under the current tuning, and the two writes. */
export function minigameDebugProps(state: GameState, dispatch?: GameDispatch): MinigameDebugProps {
  return {
    games: minigameDebugGames(state.debug.minigameTuning),
    onSetParam: (kind, paramId, value) => {
      dispatch?.({ type: 'DEBUG_SET_MINIGAME_PARAM', payload: { kind, paramId, value } });
    },
    onStart: (kind) => {
      dispatch?.({ type: 'DEBUG_START_MINIGAME', payload: { kind, practice: true } });
    },
    onReset: (kind, paramId) => {
      dispatch?.({ type: 'DEBUG_RESET_MINIGAME_PARAMS', payload: { kind, paramId } });
    },
    prepareExport: (kind) => prepareMinigameLogExport(kind, state.debug.minigameTuning),
  };
}
