/** How the debug commands name a place: always with its id, because the id is what `debug move` accepts exactly. */
import { findBodyById } from '@/engine/gameStateMachine.debugMove';
import type { GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '@/lib/records';

export function systemLabel(state: GameState, systemId: string): string {
  return `${lookup(state.universeNodes, systemId)?.name ?? systemId} (${systemId})`;
}

/** A system or a body (a body's label also names its system). */
export function placeLabel(state: GameState, placeId: string): string {
  const body = findBodyById(state, placeId);
  if (body === undefined) return systemLabel(state, placeId);
  return `${body.name} (${body.id}) in ${systemLabel(state, body.systemId)}`;
}
