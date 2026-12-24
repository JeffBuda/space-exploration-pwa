/**
 * The composition root: the only place that names both the engine and the games it runs.
 * Everything else imports `gameReducer` from here, so the engine stays free of game content.
 */
import { registryOf } from '@/engine/engineEnv';
import { createGameReducer } from '@/engine/gameStateMachine';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { withStateTransitionLogging, type StateTransitionLogEntry } from '@/engine/stateLogger';
import { createPyBotFreighterTurnEvaluator } from '@/lib/pybotFreighterRunner';
import { MINIGAME_DEFS } from '@/minigames';

export const gameMinigameRegistry = registryOf(MINIGAME_DEFS);

/** Runs freighter scripts on the real PyBot VM; the reducer and the offline path share it. */
export const gameHackBotTurns = createPyBotFreighterTurnEvaluator();

export const gameReducer = createGameReducer({
  minigames: gameMinigameRegistry,
  hackBotTurns: gameHackBotTurns,
});

export interface LoggedReduction {
  readonly state: GameState;
  /** The Log entry the action produced; null for steady-state ticks and anything the Log skips. */
  readonly entry: StateTransitionLogEntry | null;
}

/**
 * One reduction plus the Log entry it produces, for shells that keep their own log. `clock` stamps the
 * entry, so a headless run can use simulated time and stay reproducible.
 */
export function reduceLogged(
  state: GameState,
  action: GameAction,
  clock: () => number
): LoggedReduction {
  const entries: StateTransitionLogEntry[] = [];
  const reduce = withStateTransitionLogging(gameReducer, {
    clock,
    onEntry: (entry) => {
      entries.push(entry);
    },
  });
  const next = reduce(state, action);
  return { state: next, entry: entries[0] ?? null };
}
