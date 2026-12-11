import { lookup } from '@/lib/records';
import { SAVED_COURSE_SLOT_ID } from './constants';
import type { GameState } from './gameStateMachine.types';
import { isValidAnchoredRoute, routeAnchorId, sanitizeAnchoredRoute } from './routeEngine';
import { getKnownUniverseSubgraph } from './starMapDiscovery';

/**
 * Put the saved course into the chart. It loads only when it is a contiguous chain
 * from the anchor over known lanes; otherwise the state is returned unchanged.
 */
export function loadSavedCourse(state: GameState): GameState {
  const slot = lookup(state.routeSlots, SAVED_COURSE_SLOT_ID);
  if (!slot) return state;
  const { knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  // Auto-reverse when the ship is already at the saved course's destination so
  // loading it heads back the way it came.
  const anchor = routeAnchorId(state);
  let route: readonly string[] = slot;
  if (route.length > 0 && anchor === route[route.length - 1]) {
    route = route.reduceRight<string[]>((acc, id) => [...acc, id], []);
  }
  // Drop a leading stop equal to the current system, then require the whole
  // chain to be contiguous over known hyperlanes (this also rejects unrevealed stops).
  const stops = sanitizeAnchoredRoute(anchor, route);
  if (!isValidAnchoredRoute(anchor, stops, knownEdges)) return state;
  return { ...state, activeRoute: stops };
}

/**
 * Arrival fills an empty chart with the saved course, so the map opens on it.
 * Clearing the chart leaves it empty until the next arrival.
 */
export function autoLoadSavedCourse(state: GameState): GameState {
  return state.activeRoute.length === 0 ? loadSavedCourse(state) : state;
}
