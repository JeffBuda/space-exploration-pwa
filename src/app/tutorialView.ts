import type { GameState } from '@/engine/gameStateMachine';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import type { MinigameKind } from '@/engine/minigames/minigame.types';
import type { HelpTutorialAck } from '@/components/layout/HelpDialog';
import type { ScreenTutorial } from '@/components/layout/ScreenHelp';

/** The tutorial key of a minigame's briefing, kept beside the screen ids in the engine's list. */
export function minigameTutorialId(kind: MinigameKind): string {
  return `minigame:${kind}`;
}

/** Tutorial mode for the shell's screens. `ready` holds the auto-open until the run has loaded. */
export function screenTutorial(
  state: GameState,
  dispatch: GameDispatch | undefined,
  ready: boolean
): ScreenTutorial {
  return {
    enabled: state.tutorial.enabled,
    ready,
    understoodIds: state.tutorial.dismissedScreenIds,
    onUnderstoodChange: (screenId, understood) =>
      dispatch?.({ type: 'SET_TUTORIAL_SCREEN_UNDERSTOOD', payload: { screenId, understood } }),
  };
}

/** A minigame's briefing tutorial; absent when tutorial mode is off. */
export function minigameTutorial(
  state: GameState,
  dispatch: GameDispatch,
  kind: MinigameKind
): HelpTutorialAck | undefined {
  if (!state.tutorial.enabled) return undefined;
  const screenId = minigameTutorialId(kind);
  return {
    understood: state.tutorial.dismissedScreenIds.includes(screenId),
    onUnderstoodChange: (understood) =>
      dispatch({ type: 'SET_TUTORIAL_SCREEN_UNDERSTOOD', payload: { screenId, understood } }),
  };
}
