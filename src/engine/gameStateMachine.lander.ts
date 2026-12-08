/**
 * Entry and abort of the Mining Probe Lander. The flight itself is a replay-verified minigame
 * (see `gameStateMachine.minigames.ts`); this only hands a finished descent to it.
 */
import { lookup } from '@/lib/records';
import { beginMinigame, failActiveMinigame } from './gameStateMachine.minigames';
import type { GameState } from './gameStateMachine.types';
import { landerContext } from './minigames/lander.binding';

/** The descent is over: the probe starts its landing run on the selected body. */
export function enterLander(state: GameState): GameState {
  const body = lookup(state.universeBodies, state.currentLocationId)?.find(
    (candidate) => candidate.id === state.selectedBodyId
  );
  const context = landerContext(body?.id ?? state.selectedBodyId ?? state.currentLocationId, {
    kind: body?.kind ?? 'planet',
    safety: body?.safety ?? 'Safe',
  });
  return beginMinigame({ ...state, descentRemainingSeconds: 0 }, 'MINING_PROBE_LANDER', context);
}

export function handleAdvanceLanding(state: GameState): GameState {
  return state.gamePhase === 'LANDING_APPROACH' ? enterLander(state) : state;
}

/** Calling off the descent: free during the approach, a lost probe once the lander is flying. */
export function handleAbortLanding(state: GameState): GameState {
  if (state.gamePhase === 'MINING_PROBE_LANDER') return failActiveMinigame(state);
  return { ...state, gamePhase: 'ORBITING_BODY', descentRemainingSeconds: 0 };
}
