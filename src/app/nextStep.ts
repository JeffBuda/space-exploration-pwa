import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import { nextObjective } from '@/playkit/autopilot/objective';
import { describeObjective, type ObjectiveNames } from '@/app/objectiveCopy';

function namesOf(state: GameState): ObjectiveNames {
  return {
    node: (nodeId) => lookup(state.universeNodes, nodeId)?.name ?? nodeId,
    body: (bodyId) =>
      (lookup(state.universeBodies, state.currentLocationId) ?? []).find((b) => b.id === bodyId)
        ?.name ?? bodyId,
  };
}

/** One line for the help bar: what is most worth doing now. */
export function resolveNextStepText(state: GameState): string {
  const { title, detail } = describeObjective(nextObjective(state), namesOf(state));
  const closedDetail = /[.!?]$/.test(detail) ? detail : `${detail}.`;
  return `Next: ${title}. ${closedDetail}`;
}
