import type { GameState, TutorialState } from './gameStateMachine.types';

/** Tutorial mode for a new game: on, with no screen marked understood. */
export const INITIAL_TUTORIAL: TutorialState = { enabled: true, dismissedScreenIds: [] };

export function handleSetTutorialEnabled(
  state: GameState,
  payload: { enabled: boolean }
): GameState {
  if (typeof payload.enabled !== 'boolean') return state;
  return { ...state, tutorial: { ...state.tutorial, enabled: payload.enabled } };
}

export function handleResetTutorial(state: GameState): GameState {
  return { ...state, tutorial: INITIAL_TUTORIAL };
}

export function handleSetTutorialScreenUnderstood(
  state: GameState,
  payload: { screenId: string; understood: boolean }
): GameState {
  if (typeof payload.screenId !== 'string' || typeof payload.understood !== 'boolean') return state;
  const { dismissedScreenIds } = state.tutorial;
  const isUnderstood = dismissedScreenIds.includes(payload.screenId);
  if (isUnderstood === payload.understood) return state;
  const next = payload.understood
    ? [...dismissedScreenIds, payload.screenId]
    : dismissedScreenIds.filter((id) => id !== payload.screenId);
  return { ...state, tutorial: { ...state.tutorial, dismissedScreenIds: next } };
}
