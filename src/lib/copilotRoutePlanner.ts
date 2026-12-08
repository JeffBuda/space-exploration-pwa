/**
 * Nav-map route and system-telemetry commands for the Ship Co-Pilot.
 *
 * Routes are edited with the same engine pieces the star map uses: Dijkstra over
 * the known hyperlanes (`findShortestPath`) and the reducer's `PLOT_ROUTE_NODE` /
 * `CLEAR_ROUTE` / `SAVE_ROUTE_SLOT` actions, so a Co-Pilot route is always a
 * contiguous chain anchored at the ship's current system.
 */
import { lookup } from '@/lib/records';
import type { GameAction, GamePhase, GameState } from '@/engine/gameStateMachine.types';
import type { RouteSummary } from '@/engine/mapTypes';
import { computeRouteSummary, findShortestPath } from '@/engine/routeEngine';
import { formatDuration } from '@/lib/game';
import { buildKnownMapView } from '@/lib/knownMap';
import {
  actionPlan,
  blockedPlan,
  phaseLabel,
  plural,
  readOnlyPlan,
  systemNameOf,
} from './copilotPlanSupport';
import type { CopilotPlan, CopilotReply, RouteCommand } from './copilotTypes';
import { formatEnergyNeeded } from './hudFormat';
import { formatHudEnergy } from './hudTitle';

/** Route slot the Co-Pilot's `save route` writes to. */
const COPILOT_ROUTE_SLOT = 'copilot';

/** The route cannot be edited while the ship is committed to something else. */
const ROUTE_LOCKED_PHASES: ReadonlySet<GamePhase> = new Set([
  'INSTALL_GATE',
  'IN_TRANSIT',
  'PIRATE_ENCOUNTER',
  'PIRATE_LOSS',
  'CODEX_VICTORY',
]);

/** Route summary over the known (fog-of-war filtered) map, as the Nav tab shows it. */
export function routeSummaryOf(state: GameState): RouteSummary {
  const { nodes, edges } = buildKnownMapView(state);
  return computeRouteSummary(
    nodes,
    edges,
    state.currentLocationId,
    state.activeRoute,
    state.currentEnergy
  );
}

function lockReason(state: GameState): string | null {
  if (!ROUTE_LOCKED_PHASES.has(state.gamePhase)) return null;
  return `Route planning is locked on the ${phaseLabel(state)} screen. Finish this first, then ask again.`;
}

function routeTotals(summary: RouteSummary): string {
  return `${plural(summary.legs.length, 'hop')}, ${summary.totalEnergyCost} EN`;
}

/** Leg-by-leg reply for the route as it stands in `state`. */
function describeRoute(state: GameState, headline: string): CopilotReply {
  const summary = routeSummaryOf(state);
  if (summary.legs.length === 0) {
    return { text: `${headline}\nNo stops are plotted.`, viewOnMap: true };
  }
  const legs = summary.legs.map(
    (leg, i) =>
      `${i + 1}. ${systemNameOf(state, leg.fromNodeId)} → ${leg.toNodeName} · ${leg.distanceLY} LY · ${leg.energyCost} EN · ${formatDuration(leg.durationSeconds)}`
  );
  const afford = summary.canAfford
    ? `You have ${formatHudEnergy(state.currentEnergy)} EN — enough.`
    : `You have ${formatHudEnergy(state.currentEnergy)} EN — short by ${formatEnergyNeeded(summary.energyShortfall)} EN.`;
  const total = `Total: ${plural(summary.legs.length, 'hop')} · ${summary.totalDistanceLY.toFixed(1)} LY · ${summary.totalEnergyCost} EN · ${formatDuration(summary.totalDurationSeconds)}`;
  return { text: [headline, ...legs, total, afford].join('\n'), viewOnMap: true };
}

/** Rebuild the route as exactly `stops` (clear, then plot each contiguous hop). */
function rebuildRouteActions(stops: readonly string[]): GameAction[] {
  return [
    { type: 'CLEAR_ROUTE' },
    ...stops.map((nodeId): GameAction => ({ type: 'PLOT_ROUTE_NODE', payload: { nodeId } })),
  ];
}

function planSelect(state: GameState, systemId: string): CopilotPlan {
  const name = systemNameOf(state, systemId);
  const intent = `Plot route to ${name}`;
  const locked = lockReason(state);
  if (locked) return blockedPlan(intent, locked);
  if (systemId === state.currentLocationId) {
    return blockedPlan(intent, `You are already in ${name}.`);
  }
  if (state.activeRoute.includes(systemId)) {
    return blockedPlan(intent, `${name} is already on your route.`);
  }
  const tailId = state.activeRoute.at(-1) ?? state.currentLocationId;
  const path = findShortestPath(buildKnownMapView(state).edges, tailId, systemId);
  if (!path) {
    return blockedPlan(
      intent,
      `No charted hyperlane path from ${systemNameOf(state, tailId)} to ${name}. Scan the systems on the way to chart more lanes.`
    );
  }
  const stops = path.slice(1);
  if (stops.some((id) => id === state.currentLocationId || state.activeRoute.includes(id))) {
    return blockedPlan(intent, `The only path to ${name} doubles back over your route.`);
  }
  const verb = state.activeRoute.length === 0 ? 'Plot route to' : 'Extend route to';
  const actions = stops.map((nodeId): GameAction => ({
    type: 'PLOT_ROUTE_NODE',
    payload: { nodeId },
  }));
  return actionPlan(
    state,
    (next) => `${verb} ${name} — ${routeTotals(routeSummaryOf(next))}`,
    actions,
    (next) => describeRoute(next, `Route plotted to ${name}.`)
  );
}

function planRemoveStop(state: GameState, systemId: string | null): CopilotPlan {
  const index =
    systemId === null ? state.activeRoute.length - 1 : state.activeRoute.indexOf(systemId);
  const name = systemNameOf(state, systemId ?? state.activeRoute.at(-1) ?? '');
  const intent = systemId === null ? 'Remove the last route stop' : `Remove ${name} from the route`;
  const locked = lockReason(state);
  if (locked) return blockedPlan(intent, locked);
  if (state.activeRoute.length === 0) return blockedPlan(intent, 'Your route is empty.');
  if (index < 0) return blockedPlan(intent, `${name} is not on your route.`);
  const later = state.activeRoute.length - 1 - index;
  const suffix = later > 0 ? ` and ${plural(later, 'later stop')}` : '';
  return actionPlan(
    state,
    `Remove ${name}${suffix} from the route`,
    rebuildRouteActions(state.activeRoute.slice(0, index)),
    (next) => describeRoute(next, `Removed ${name}${suffix}.`)
  );
}

function planSaveRoute(state: GameState): CopilotPlan {
  const intent = 'Save the current route';
  const locked = lockReason(state);
  if (locked) return blockedPlan(intent, locked);
  if (state.activeRoute.length === 0) {
    return blockedPlan(intent, 'Nothing to save. Plot a route first, e.g. "select <system>".');
  }
  const stops = plural(state.activeRoute.length, 'stop');
  return actionPlan(
    state,
    `Save the current route (${stops})`,
    [{ type: 'SAVE_ROUTE_SLOT', payload: { slotId: COPILOT_ROUTE_SLOT } }],
    (next) => describeRoute(next, `Route saved (${stops}).`)
  );
}

function planClearRoute(state: GameState): CopilotPlan {
  const intent = 'Clear the route';
  const locked = lockReason(state);
  if (locked) return blockedPlan(intent, locked);
  if (state.activeRoute.length === 0) return blockedPlan(intent, 'Your route is already empty.');
  return actionPlan(state, intent, [{ type: 'CLEAR_ROUTE' }], (next) =>
    describeRoute(next, 'Route cleared.')
  );
}

function planInfo(state: GameState, systemId: string): CopilotPlan {
  const { nodes, edges } = buildKnownMapView(state);
  const node = lookup(nodes, systemId);
  const name = systemNameOf(state, systemId);
  const path = findShortestPath(edges, state.currentLocationId, systemId);
  const away = path ? routeSummaryFor(state, path.slice(1)) : null;
  const distance =
    systemId === state.currentLocationId
      ? 'Current system'
      : away
        ? `${routeTotals(away)} · ${away.totalDistanceLY.toFixed(1)} LY`
        : 'No charted path yet';
  const rows = [
    { label: 'Safety', value: node?.safety ?? 'Unknown' },
    { label: 'Spaceport', value: node?.hasSpaceport ? 'Yes' : 'No' },
    { label: 'Frontier', value: node?.isFrontier ? 'Yes (unscanned)' : 'No' },
    { label: 'Bodies', value: String(node?.bodyCount ?? 0) },
    {
      label: 'Spectral hints',
      value: node?.resourceHints.length ? node.resourceHints.join(', ') : 'None detected',
    },
    { label: 'From here', value: distance },
  ];
  return readOnlyPlan(`Show telemetry for ${name}`, {
    text: `Telemetry for ${name}:`,
    card: { title: name, rows },
    viewOnMap: true,
  });
}

function routeSummaryFor(state: GameState, stops: readonly string[]): RouteSummary {
  const { nodes, edges } = buildKnownMapView(state);
  return computeRouteSummary(nodes, edges, state.currentLocationId, stops, state.currentEnergy);
}

/** Resolve one route / telemetry command against `state`. */
export function planRouteCommand(command: RouteCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'select':
      return planSelect(state, command.systemId);
    case 'deselect':
      return planRemoveStop(state, command.systemId);
    case 'undo':
      return planRemoveStop(state, null);
    case 'save_route':
      return planSaveRoute(state);
    case 'clear_route':
      return planClearRoute(state);
    case 'info':
      return planInfo(state, command.systemId);
  }
}
