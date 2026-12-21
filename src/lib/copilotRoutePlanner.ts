/**
 * Nav-map route and system-telemetry commands for the Ship Co-Pilot.
 *
 * Routes are edited with the same engine pieces the star map uses: Dijkstra over
 * the known hyperlanes (`findShortestPath`) and the reducer's `PLOT_ROUTE_NODE` /
 * `CLEAR_ROUTE` / `SAVE_ROUTE_SLOT` actions, so a Co-Pilot route is always a
 * contiguous chain anchored at the ship's current system.
 */
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import type { RouteSummary } from '@/engine/mapTypes';
import { computeRouteSummary, findShortestPath, routeAnchorId } from '@/engine/routeEngine';
import { SAVED_COURSE_SLOT_ID } from '@/engine/constants';
import { formatDisplayNumber, formatWholeNumber } from './formatNumber';
import { formatDuration } from '@/lib/game';
import { lookup } from '@/lib/records';
import { buildKnownMapView } from '@/lib/knownMap';
import { planChart, planSystems } from './copilotChartPlanner';
import { lockReason } from './copilotNavHops';
import {
  navQuickPrompts,
  nextBlock,
  planLanes,
  planNav,
  planNewCourse,
  planNext,
} from './copilotNavPlanner';
import { systemOverviewRows } from './copilotInspectPlanner';
import { actionPlan, blockedPlan, plural, readOnlyPlan, systemNameOf } from './copilotPlanSupport';
import type { CopilotPlan, CopilotReply, RouteCommand } from './copilotTypes';
import { formatEnergyNeeded } from './hudFormat';
import { formatHudEnergy } from './hudTitle';

/** Route summary over the known (fog-of-war filtered) map, as the Star Map shows it. */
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

function routeTotals(summary: RouteSummary): string {
  return `${plural(summary.legs.length, 'hop')}, ${formatWholeNumber(summary.totalEnergyCost)} EN`;
}

/** Leg-by-leg reply for the route as it stands in `state`. */
function describeRoute(state: GameState, headline: string): CopilotReply {
  const summary = routeSummaryOf(state);
  const quickPrompts = navQuickPrompts(state);
  if (summary.legs.length === 0) {
    return { text: [headline, 'No stops are plotted.', nextBlock(state)].join('\n'), quickPrompts };
  }
  const legs = summary.legs.map(
    (leg, i) =>
      `${formatWholeNumber(i + 1)}. ${systemNameOf(state, leg.fromNodeId)} → ${leg.toNodeName} · ${formatDisplayNumber(leg.distanceLY, { maximumFractionDigits: 1, minimumFractionDigits: 0 })} LY · ${formatWholeNumber(leg.energyCost)} EN · ${formatDuration(leg.durationSeconds)}`
  );
  const afford = summary.canAfford
    ? `You have ${formatWholeNumber(formatHudEnergy(state.currentEnergy))} EN — enough.`
    : `You have ${formatWholeNumber(formatHudEnergy(state.currentEnergy))} EN — short by ${formatEnergyNeeded(summary.energyShortfall)} EN.`;
  const total = `Total: ${plural(summary.legs.length, 'hop')} · ${formatDisplayNumber(summary.totalDistanceLY, { maximumFractionDigits: 1 })} LY · ${formatWholeNumber(summary.totalEnergyCost)} EN · ${formatDuration(summary.totalDurationSeconds)}`;
  return { text: [headline, ...legs, total, afford, nextBlock(state)].join('\n'), quickPrompts };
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
  const tailId = state.activeRoute.at(-1) ?? routeAnchorId(state);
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
    [{ type: 'SAVE_ROUTE_SLOT' }],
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
  const { edges } = buildKnownMapView(state);
  const name = systemNameOf(state, systemId);
  const path = findShortestPath(edges, state.currentLocationId, systemId);
  const away = path ? routeSummaryFor(state, path.slice(1)) : null;
  const distance =
    systemId === state.currentLocationId
      ? 'Current system'
      : away
        ? `${routeTotals(away)} · ${formatDisplayNumber(away.totalDistanceLY, { maximumFractionDigits: 1 })} LY`
        : 'No charted path yet';
  const rows = [...systemOverviewRows(state, systemId), { label: 'From here', value: distance }];
  return readOnlyPlan(`Show telemetry for ${name}`, {
    text: `Telemetry for ${name}:`,
    card: { title: name, rows },
  });
}

function routeSummaryFor(state: GameState, stops: readonly string[]): RouteSummary {
  const { nodes, edges } = buildKnownMapView(state);
  return computeRouteSummary(nodes, edges, state.currentLocationId, stops, state.currentEnergy);
}

function planLoadRoute(state: GameState): CopilotPlan {
  const intent = 'Load the saved route';
  const locked = lockReason(state);
  if (locked) return blockedPlan(intent, locked);
  if ((lookup(state.routeSlots, SAVED_COURSE_SLOT_ID) ?? []).length === 0)
    return blockedPlan(intent, 'No saved course to load. Say "save route" first.');
  return actionPlan(state, intent, [{ type: 'LOAD_ROUTE_SLOT' }], (next) =>
    describeRoute(next, 'Saved course loaded.')
  );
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
    case 'load_route':
      return planLoadRoute(state);
    case 'clear_route':
      return planClearRoute(state);
    case 'info':
      return planInfo(state, command.systemId);
    case 'route_list':
      return readOnlyPlan('Show the current route', describeRoute(state, 'Current route:'));
    case 'chart':
      return planChart(state);
    case 'systems':
      return planSystems(state);
    case 'nav':
      return planNav(state);
    case 'next_hops':
      return planNext(state);
    case 'lanes':
      return planLanes(state, null);
    case 'new_course':
      return planNewCourse(state);
  }
}
