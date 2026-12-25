import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import type { ObjectiveStripProps } from '@/components/elements/ObjectiveStrip';
import { nextObjective, visibleObjective } from '@/playkit/autopilot/objective';

/** The one button the hub highlights when nothing else on screen is primary. */
export interface SuggestedAction {
  readonly label: string;
  readonly onPress: () => void;
}

/**
 * The Next strip's step as a button, for a hub that would otherwise have no call to action: a
 * body to scan goes straight to its scan, and any other step with somewhere to go does what a tap
 * on the strip does. Steps that only inform (waiting, arriving) offer nothing, and so does a due
 * delivery: the dock's Deliver cue is already the button for it.
 */
export function suggestedAction(
  state: GameState,
  strip: ObjectiveStripProps | undefined,
  dispatch: (action: GameAction) => void
): SuggestedAction | undefined {
  if (state.gamePhase !== 'STAR_SYSTEM_HUB' || !strip) return undefined;
  const objective = visibleObjective(state, nextObjective(state));
  if (objective.kind === 'COMPLETE_CONTRACT') return undefined;
  if (objective.kind === 'SCAN_BODY') {
    return {
      label: strip.title,
      onPress: () =>
        dispatch({ type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: objective.bodyId } }),
    };
  }
  const { onPress } = strip;
  return onPress ? { label: strip.title, onPress } : undefined;
}
