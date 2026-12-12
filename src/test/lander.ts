import type { GameState } from '@/engine/gameStateMachine.types';
import { MINIGAME_DEFS } from '@/minigames';
import { gameReducer } from '@/game/gameReducer';

/** A log with no thruster input: the probe falls and the flight is lost. */
export const FREE_FALL_LOG = { steps: 1200, events: [] } as const;

/** Submit the oracle's winning flight for the active landing; other states pass through. */
export function landProbe(state: GameState): GameState {
  const { active } = state.minigames;
  if (state.gamePhase !== 'MINIGAME' || active?.kind !== 'MINING_PROBE_LANDER') return state;
  const log = MINIGAME_DEFS[active.kind].solve(active.key, active);
  return gameReducer(state, { type: 'MINIGAME_SUBMIT', payload: { log } });
}

/** Submit a flight that never fires a thruster, so the probe crashes. */
export function crashProbe(state: GameState): GameState {
  return gameReducer(state, { type: 'MINIGAME_SUBMIT', payload: { log: FREE_FALL_LOG } });
}
