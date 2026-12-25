/**
 * Plans of the `debug` commands: the whole-sector reads (`copilotDebugReadPlanner`) and the one
 * teleport, which the reducer carries out as `DEBUG_MOVE_PLAYER`. Pure: plans against `state`.
 */
import { canDebugMovePlayer, findBodyById } from '@/engine/gameStateMachine.debugMove';
import type { GameState } from '@/engine/gameStateMachine.types';
import { placeLabel } from './copilotDebugPlaces';
import {
  planDebugColonies,
  planDebugFindElement,
  planDebugFreighters,
} from './copilotDebugReadPlanner';
import type { DebugCommand } from './copilotDebugTypes';
import { DEBUG_USAGE } from './copilotDebugUsage';
import { actionPlan, blockedPlan, readOnlyPlan, wrongScreen } from './copilotPlanSupport';
import type { CopilotCommand, CopilotPlan } from './copilotTypes';

const DEBUG_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'debug_help',
  'debug_freighters',
  'debug_colonies',
  'debug_find_element',
  'debug_move',
]);

export function isDebugCommand(command: CopilotCommand): command is DebugCommand {
  return DEBUG_KINDS.has(command.kind);
}

/** True when the ship is already exactly where `placeId` would put it. */
function alreadyThere(state: GameState, placeId: string): boolean {
  if (state.activeHop !== null) return false;
  const body = findBodyById(state, placeId);
  if (body !== undefined) {
    return state.gamePhase === 'ORBITING_BODY' && state.selectedBodyId === body.id;
  }
  return state.gamePhase === 'STAR_SYSTEM_HUB' && state.currentLocationId === placeId;
}

function planDebugMove(state: GameState, placeId: string): CopilotPlan {
  const label = placeLabel(state, placeId);
  const summary = `Debug: move the ship to ${label}`;
  if (!canDebugMovePlayer(state)) {
    return blockedPlan(summary, wrongScreen(state, 'The ship cannot be moved from here.'));
  }
  if (alreadyThere(state, placeId)) return blockedPlan(summary, `You are already at ${label}.`);
  const orbit = findBodyById(state, placeId) === undefined ? '' : ', in orbit';
  return actionPlan(state, summary, [{ type: 'DEBUG_MOVE_PLAYER', payload: { placeId } }], () => ({
    text: `Moved to ${label}${orbit}. This run is now marked as using debug commands.`,
  }));
}

export function planDebugCommand(command: DebugCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'debug_help':
      return readOnlyPlan('Debug commands', { text: DEBUG_USAGE });
    case 'debug_freighters':
      return planDebugFreighters(state);
    case 'debug_colonies':
      return planDebugColonies(state);
    case 'debug_find_element':
      return planDebugFindElement(state, command.symbol);
    case 'debug_move':
      return planDebugMove(state, command.placeId);
  }
}
