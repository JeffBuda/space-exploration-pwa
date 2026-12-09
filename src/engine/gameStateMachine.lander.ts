/**
 * Entry and abort of the Mining Probe Lander. The flight itself is a replay-verified minigame
 * (see `gameStateMachine.minigames.ts`); this only hands a finished descent to it.
 */
import type { EngineEnv } from './engineEnv';
import { beginForTrigger, failActiveMinigame } from './gameStateMachine.minigames';
import type { GameState } from './gameStateMachine.types';
import { traitsOf } from './phaseTraits';

/** The descent is over: the probe starts its landing run on the selected body. */
export function enterLander(env: EngineEnv, state: GameState): GameState {
  return beginForTrigger(env, { ...state, descentRemainingSeconds: 0 }, 'BODY_LANDING');
}

export function handleAdvanceLanding(env: EngineEnv, state: GameState): GameState {
  return state.gamePhase === 'LANDING_APPROACH' ? enterLander(env, state) : state;
}

/** Calling off the descent: free during the approach, a lost probe once the lander is flying. */
export function handleAbortLanding(env: EngineEnv, state: GameState): GameState {
  if (state.gamePhase === 'MINIGAME' && traitsOf(state).onBody)
    return failActiveMinigame(env, state);
  return { ...state, gamePhase: 'ORBITING_BODY', descentRemainingSeconds: 0 };
}
