import type { GameState } from '@/engine/gameStateMachine.types';

/**
 * A run with tutorial mode off. Tests of a screen's contents opt out, so the screen's first-visit
 * help dialog does not cover the controls they query.
 */
export function withTutorialOff(state: GameState): GameState {
  return { ...state, tutorial: { enabled: false, dismissedScreenIds: [] } };
}
