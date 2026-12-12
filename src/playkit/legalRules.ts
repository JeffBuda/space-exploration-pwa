/** Shared guards for intent `legal` and `plan` functions. */

import type { GamePhase } from '@/engine/gameStateMachine.types';
import type { Observation, ObservedBody } from './types';

const FREE_FLIGHT: readonly GamePhase[] = ['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME'];

export function inPhase(obs: Observation, ...phases: readonly GamePhase[]): boolean {
  return phases.includes(obs.gamePhase);
}

/** The hub and the spaceport lobby: where routes are edited and warp starts. */
export function isFreeFlight(obs: Observation): boolean {
  return FREE_FLIGHT.includes(obs.gamePhase);
}

/** Fog of war: an id the player has not revealed is never planned. */
export function isRevealed(obs: Observation, nodeId: string | undefined): nodeId is string {
  return nodeId !== undefined && obs.revealedNodeIds.includes(nodeId);
}

export function selectedBody(obs: Observation): ObservedBody | undefined {
  return obs.bodies.find((body) => body.id === obs.selectedBodyId);
}

export function bodyById(obs: Observation, bodyId: string | undefined): ObservedBody | undefined {
  return obs.bodies.find((body) => body.id === bodyId);
}
