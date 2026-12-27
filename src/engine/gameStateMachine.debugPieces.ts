import type { GameAction, GameState } from './gameStateMachine.types';
import { handleDebugMovePlayer } from './gameStateMachine.debugMove';
import { handleDebugNewRun } from './gameStateMachine.debugNewRun';
import { handleDebugReveal } from './gameStateMachine.debugReveal';
import { handleDebugRemove, handleDebugSpawn } from './gameStateMachine.debugSpawn';

/** The debug actions that move the ship, or add, remove, reveal or replace what the run holds. */
export const DEBUG_PIECE_HANDLERS: Readonly<
  Record<string, (state: GameState, action: GameAction) => GameState>
> = {
  DEBUG_MOVE_PLAYER: (state, action) =>
    action.type === 'DEBUG_MOVE_PLAYER'
      ? handleDebugMovePlayer(state, action.payload.placeId)
      : state,
  DEBUG_SPAWN: handleDebugSpawn,
  DEBUG_REMOVE: handleDebugRemove,
  DEBUG_REVEAL: handleDebugReveal,
  DEBUG_NEW_RUN: handleDebugNewRun,
};
