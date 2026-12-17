/** Advice in words from the solver's objective. Read-only, and fog-filtered like the Next strip. */
import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import { knownMapOf, nearestUnscanned } from '@/playkit/autopilot/advisor';
import { extractionSecondsLeft } from '@/playkit/autopilot/extraction';
import {
  SCAN_SYSTEM_ENERGY_COST,
  nextObjective,
  visibleObjective,
} from '@/playkit/autopilot/objective';
import type { CopilotAdvisor, CopilotHint, HintLevel } from '@/lib/copilotTypes';
import { draftFor, hintAt, type AdviceScene } from './adviceCopy';

function sceneOf(state: GameState): AdviceScene {
  const here = lookup(state.universeBodies, state.currentLocationId) ?? [];
  const selected = state.selectedBodyId;
  const nameOf = (nodeId: string): string => lookup(state.universeNodes, nodeId)?.name ?? nodeId;
  const frontierId = nearestUnscanned(state, knownMapOf(state));
  return {
    gamePhase: state.gamePhase,
    resultHeld: Boolean(state.minigames.pendingResult),
    route: state.activeRoute,
    bodyScanned: selected !== null && state.scannedBodyIds.includes(selected),
    selectedBodyId: selected,
    miningSymbol: state.gamePhase === 'LANDED_MINING' ? state.miningElement : null,
    systemScanned: state.scannedSystemIds.includes(state.currentLocationId),
    frontierName: frontierId === null ? null : nameOf(frontierId),
    scanAffordable: state.currentEnergy >= SCAN_SYSTEM_ENERGY_COST,
    extractionSeconds: extractionSecondsLeft(state),
    names: {
      node: nameOf,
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
