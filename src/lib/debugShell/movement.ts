/** The two stages that move the ship: `move` teleports it and `dock` enters the port it is at. */
import { canDebugMovePlayer, findBodyById } from '@/engine/gameStateMachine.debugMove';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { placeLabel } from '../copilotDebugPlaces';
import { applyActions, phaseLabel, wrongScreen } from '../copilotPlanSupport';
import { lookup } from '../records';
import type { Parsed } from './types';

export interface Step {
  readonly actions: readonly GameAction[];
  readonly text: string;
  /** The state once the actions have run, so a later stage sees where the ship is. */
  readonly next: GameState;
}

/** True when the ship is already exactly where `placeId` would put it. */
function alreadyThere(state: GameState, placeId: string): boolean {
  if (state.activeHop !== null) return false;
  const body = findBodyById(state, placeId);
  if (body !== undefined)
    return state.gamePhase === 'ORBITING_BODY' && state.selectedBodyId === body.id;
  return state.gamePhase === 'STAR_SYSTEM_HUB' && state.currentLocationId === placeId;
}

export function moveStep(state: GameState, placeId: string): Parsed<Step> {
  const label = placeLabel(state, placeId);
  if (!canDebugMovePlayer(state)) {
    return { ok: false, error: wrongScreen(state, 'The ship cannot be moved from here.') };
  }
  if (alreadyThere(state, placeId)) return { ok: false, error: `You are already at ${label}.` };
  const actions: readonly GameAction[] = [{ type: 'DEBUG_MOVE_PLAYER', payload: { placeId } }];
  const next = applyActions(state, actions);
  if (next === state)
    return { ok: false, error: 'The ship rejected that move. Nothing was changed.' };
  const orbit = findBodyById(state, placeId) === undefined ? '' : ', in orbit';
  return {
    ok: true,
    value: {
      actions,
      next,
      text: `Moved to ${label}${orbit}. This run is now marked as using debug commands.`,
    },
  };
}

export function dockStep(state: GameState): Parsed<Step> {
  const node = lookup(state.universeNodes, state.currentLocationId);
  if (state.gamePhase !== 'STAR_SYSTEM_HUB') {
    return {
      ok: false,
      error: `Docking needs the system hub. You are on the ${phaseLabel(state)} screen.`,
    };
  }
  if (node?.hasSpaceport !== true) {
    return {
      ok: false,
      error: `${node?.name ?? state.currentLocationId} has no spaceport to dock at.`,
    };
  }
  const actions: readonly GameAction[] = [
    { type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } },
  ];
  const next = applyActions(state, actions);
  if (next === state)
    return { ok: false, error: 'The port refused the ship. Nothing was changed.' };
  const fee = state.credits - next.credits;
  const paid = fee > 0 ? ` (docking fee ${String(fee)} cr)` : '';
  return { ok: true, value: { actions, next, text: `Docked at ${node.name}${paid}.` } };
}
