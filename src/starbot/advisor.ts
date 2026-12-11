/** Advice in words from the solver's objective. Read-only, and fog-filtered like the Next strip. */
import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import { extractionSecondsLeft } from '@/playkit/autopilot/extraction';
import { nextObjective, visibleObjective } from '@/playkit/autopilot/objective';
import type { CopilotAdvisor, CopilotHint, HintLevel } from '@/lib/copilotTypes';
import { draftFor, hintAt, type AdviceScene } from './adviceCopy';

function sceneOf(state: GameState): AdviceScene {
  const here = lookup(state.universeBodies, state.currentLocationId) ?? [];
  const selected = state.selectedBodyId;
  return {
    gamePhase: state.gamePhase,
    route: state.activeRoute,
    bodyScanned: selected !== null && state.scannedBodyIds.includes(selected),
    miningSymbol: state.gamePhase === 'LANDED_MINING' ? state.miningElement : null,
    systemScanned: state.scannedSystemIds.includes(state.currentLocationId),
    countdownSeconds:
      state.gamePhase === 'ORBITING_BODY'
        ? state.scanRemainingSeconds
        : state.gamePhase === 'LANDING_APPROACH'
          ? state.descentRemainingSeconds
          : 0,
    extractionSeconds: extractionSecondsLeft(state),
    names: {
      node: (nodeId) => lookup(state.universeNodes, nodeId)?.name ?? nodeId,
      body: (bodyId) => here.find((body) => body.id === bodyId)?.name ?? bodyId,
    },
  };
}

export function getNextHint(state: Readonly<GameState>, level: HintLevel): CopilotHint | null {
  const objective = visibleObjective(state, nextObjective(state));
  const draft = draftFor(objective, sceneOf(state));
  return draft === null ? null : hintAt(draft, level);
}

export const COPILOT_ADVISOR: CopilotAdvisor = { getNextHint };
