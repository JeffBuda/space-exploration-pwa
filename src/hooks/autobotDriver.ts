/**
 * Runs AutoBot on the game's one clock. `usePersistentGame` calls `driveAutoBot` after every
 * applied state change; when the clock (`elapsedSeconds`) has moved since the last evaluation the
 * engine planner names this tick's step and the actions go through the normal dispatch pipeline,
 * so every one is reduced, logged and saved like a player's. No timer of its own, and at most one
 * game action per tick: the planner (`planAutoBotStep`) decides everything; this module only
 * waits for the right moment and sends what it is told. Pure apart from the dispatch it is given.
 */
import { planAutoBotStep, type StepReducer } from '@/engine/autobotStep';
import type { GameDispatch, GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';

/** True while AutoBot must wait: the welcome-back card is up, or the game itself raised a card or menu. */
export function autobotWaiting(state: GameState, welcomeBackOpen: boolean): boolean {
  return welcomeBackOpen || (state.lastDiscovery ?? null) !== null || state.systemMenuOpen;
}

/**
 * Send this tick's AutoBot step through `dispatch`, unless AutoBot is waiting, is not ACTIVE, or
 * already evaluated at this `elapsedSeconds`. Returns the stamp to keep: the tick that was
 * evaluated, or the previous stamp when nothing was sent (so a charter resumed mid-tick still acts).
 */
export function driveAutoBot(
  state: GameState,
  dispatch: GameDispatch,
  evaluatedAt: number | null,
  waiting: boolean,
  reduce: StepReducer = gameReducer
): number | null {
  if (waiting || state.autobot.mode !== 'ACTIVE') return evaluatedAt;
  if (evaluatedAt === state.elapsedSeconds) return evaluatedAt;
  for (const action of planAutoBotStep(state, reduce)) dispatch(action);
  return state.elapsedSeconds;
}
