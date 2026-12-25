/**
 * Tester teleport: put the ship at any system, or in orbit of any planet or moon, wherever it is on
 * the sector graph. Unlike a warp it costs nothing and needs no known lane, but the arrival is the
 * ordinary one: the system becomes known and visited, so the map, the market and the bodies work.
 */
import { lookup } from '@/lib/records';
import type { CelestialBody, GameState } from './gameStateMachine.types';
import { handleTakeOff } from './gameStateMachine.orbits';
import { traitsOf } from './phaseTraits';
import { applyArrivalDiscovery } from './starMapDiscovery';

/** True on the screens the ship can be lifted out of: every one the route is not locked on, never a live minigame. */
export function canDebugMovePlayer(state: GameState): boolean {
  return state.gamePhase !== 'MINIGAME' && !traitsOf(state).routeLocked;
}

/** The planet or moon with this id, wherever it is, or `undefined`. */
export function findBodyById(state: GameState, bodyId: string): CelestialBody | undefined {
  for (const bodies of Object.values(state.universeBodies)) {
    const found = bodies.find((body) => body.id === bodyId);
    if (found) return found;
  }
  return undefined;
}

/** The system a place id names (the id of a system, or of a body in it), or `null` for anything else. */
function systemOfPlace(
  state: GameState,
  placeId: string,
  body: CelestialBody | undefined
): string | null {
  if (body) return body.systemId;
  return lookup(state.universeNodes, placeId) ? placeId : null;
}

/**
 * Move the ship to `placeId`: a system id parks it at that system's hub, a body id puts it in orbit of
 * that body. An unknown id, or a screen the ship cannot be lifted out of, leaves the state untouched.
 */
export function handleDebugMovePlayer(state: GameState, placeId: unknown): GameState {
  if (typeof placeId !== 'string' || !canDebugMovePlayer(state)) return state;
  const body = findBodyById(state, placeId);
  const systemId = systemOfPlace(state, placeId, body);
  if (systemId === null) return state;
  const grounded = handleTakeOff(state);
  return {
    ...grounded,
    ...applyArrivalDiscovery(grounded.universeNodes, grounded.revealedNodeIds, systemId),
    visitedSystemIds: grounded.visitedSystemIds.includes(systemId)
      ? grounded.visitedSystemIds
      : [...grounded.visitedSystemIds, systemId],
    currentLocationId: systemId,
    activeHop: null,
    activeRoute: [],
    ambushTriggeredThisLeg: false,
    selectedBodyId: body?.id ?? null,
    miningElement: null,
    miningProgressSeconds: 0,
    systemMenuOpen: false,
    gamePhase: body ? 'ORBITING_BODY' : 'STAR_SYSTEM_HUB',
  };
}
