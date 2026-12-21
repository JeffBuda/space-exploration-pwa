/**
 * The chart-planning view of the course, for the Ship Co-Pilot: where the course ends and which
 * hops may be added to it next. Both come from the fog-of-war map (`buildKnownMapView`) and the
 * engine's own route validator, so a hop listed here is a hop `PLOT_ROUTE_NODE` accepts. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { laneRisk } from '@/engine/laneIntel';
import { traitsOf } from '@/engine/phaseTraits';
import { computeRouteSummary, isValidAnchoredRoute, routeAnchorId } from '@/engine/routeEngine';
import { getEdgeTravelMetrics } from '@/engine/starMapDiscovery';
import { buildKnownMapView } from '@/lib/knownMap';
import { lookup } from '@/lib/records';
import { phaseLabel, systemNameOf } from './copilotPlanSupport';

export interface NavHop {
  readonly id: string;
  readonly name: string;
  readonly distanceLY: number;
  readonly energyCost: number;
  readonly durationSeconds: number;
  readonly tags: readonly string[];
}

/** Why route planning is refused on this screen, or null when the course may be edited. */
export function lockReason(state: GameState): string | null {
  if (!traitsOf(state).routeLocked) return null;
  return `Route planning is locked on the ${phaseLabel(state)} screen. Finish this first, then ask again.`;
}

/** The last stop of the course, or where the course would start when it is empty. */
export function courseEndId(state: GameState): string {
  return state.activeRoute.at(-1) ?? routeAnchorId(state);
}

/** The course as the Star Map shows it, chained from where it starts. */
export function courseSummary(state: GameState) {
  const { nodes, edges } = buildKnownMapView(state);
  return computeRouteSummary(
    nodes,
    edges,
    routeAnchorId(state),
    state.activeRoute,
    state.currentEnergy
  );
}

/** What the player knows of a lane's pirates. Lanes at Sol are never pirated; others are learned. */
export function laneTag(state: GameState, edge: RouteEdge): string | null {
  if (edge.sourceId === 'sol' || edge.targetId === 'sol') return 'clear';
  const risk = laneRisk(state, edge.id);
  if (risk === 'pirated') return 'pirates';
  return risk === 'clear' ? 'clear' : null;
}

function otherEnd(edge: RouteEdge, id: string): string | null {
  if (edge.sourceId === id) return edge.targetId;
  return edge.targetId === id ? edge.sourceId : null;
}

function hopTo(
  state: GameState,
  nodes: Readonly<Record<string, StarNode>>,
  edge: RouteEdge,
  id: string
): NavHop {
  const node = lookup(nodes, id);
  const unscanned = state.scannedSystemIds.includes(id) ? [] : ['unscanned'];
  const port = node?.hasSpaceport ? ['port'] : [];
  const risk = laneTag(state, edge);
  return {
    id,
    name: systemNameOf(state, id),
    ...getEdgeTravelMetrics(edge.distanceLY),
    tags: [...port, ...unscanned, ...(risk === null ? [] : [risk])],
  };
}

/**
 * The systems one charted lane from the course end that the engine would accept as the next stop,
 * nearest first. A lane back onto the course or to the origin is never listed.
 */
export function nextHops(state: GameState): readonly NavHop[] {
  const { nodes, edges } = buildKnownMapView(state);
  const end = courseEndId(state);
  const anchor = routeAnchorId(state);
  return edges
    .flatMap((edge) => {
      const id = otherEnd(edge, end);
      if (id === null) return [];
      return isValidAnchoredRoute(anchor, [...state.activeRoute, id], edges)
        ? [hopTo(state, nodes, edge, id)]
        : [];
    })
    .sort((a, b) => a.distanceLY - b.distanceLY || a.name.localeCompare(b.name));
}
