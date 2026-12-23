import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import type { LogTransition } from '@/components/elements/logRows';
import { reduceLogged } from '@/game/gameReducer';

/** The game state together with the Log transitions the actions that led to it produced. */
export interface LoggedState {
  readonly state: GameState;
  readonly log: readonly LogTransition[];
}

/** Log entries are stamped with simulated time, so the same run always logs the same times. */
export const simMillis = (state: GameState): number => Math.round(state.elapsedSeconds * 1000);

export const unlogged = (state: GameState): LoggedState => ({ state, log: [] });

/** Applies the actions in order, adding each Log entry the engine records to `start.log`. */
export function reduceAllLogged(start: LoggedState, actions: readonly GameAction[]): LoggedState {
  return actions.reduce<LoggedState>((acc, action) => {
    const { state, entry } = reduceLogged(acc.state, action, () => simMillis(acc.state));
    return { state, log: entry === null ? acc.log : [...acc.log, entry] };
  }, start);
}
