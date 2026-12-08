import { gameReducer } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { MINIGAMES } from '@/engine/minigames/registry';

/** A log with no thruster input: the probe falls and the flight is lost. */
export const FREE_FALL_LOG = { steps: 1200, events: [] } as const;

/** Submit the oracle's winning flight for the active landing; other states pass through. */
export function landProbe(state: GameState): GameState {
  const { active } = state.minigames;
  if (state.gamePhase !== 'MINING_PROBE_LANDER' || !active) return state;
  const log = MINIGAMES[active.kind].solve(active.key);
  return gameReducer(state, { type: 'MINIGAME_SUBMIT', payload: { log } });
}

/** Submit a flight that never fires a thruster, so the probe crashes. */
export function crashProbe(state: GameState): GameState {
  return gameReducer(state, { type: 'MINIGAME_SUBMIT', payload: { log: FREE_FALL_LOG } });
}
