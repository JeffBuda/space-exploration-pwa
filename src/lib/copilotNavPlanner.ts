/**
 * Chart planning in words, for the Ship Co-Pilot: the NAV overview, the hops that may be added next,
 * the charted lanes, and starting a new course. Everything shown comes from the fog-of-war map, so
 * a system or lane the player has not charted never appears. The only change a command here makes
 * is `CLEAR_ROUTE`; adding a stop is the existing `select` command. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { RouteEdge } from '@/engine/mapTypes';
import { routeAnchorId } from '@/engine/routeEngine';
import { DISCOVERY_CONSTANTS } from '@/engine/starMapDiscovery';
import { formatDuration } from '@/lib/game';
import { buildKnownMapView } from '@/lib/knownMap';
import { formatDisplayNumber, formatWholeNumber } from './formatNumber';
import {
  courseEndId,
  courseSummary,
  laneTag,
  lockReason,
  nextHops,
  type NavHop,
} from './copilotNavHops';
import {
  SYSTEM_SCAN_PHASES,
  WARP_PHASES,
  actionPlan,
  blockedPlan,
  plural,
  readOnlyPlan,
  systemNameOf,
} from './copilotPlanSupport';
import type { CopilotPlan, CopilotReply } from './copilotTypes';
import { formatEnergyNeeded } from './hudFormat';
import { formatHudEnergy } from './hudTitle';

const MAX_HOP_CHIPS = 3;
const MAX_CHIPS = 5;

function lightYears(distanceLY: number): string {
  return `${formatDisplayNumber(distanceLY, { maximumFractionDigits: 1, minimumFractionDigits: 0 })} LY`;
}

function hopLine(hop: NavHop, index: number): string {
  const facts = [
    lightYears(hop.distanceLY),
    `${formatWholeNumber(hop.energyCost)} EN`,
    formatDuration(hop.durationSeconds),
    ...(hop.tags.length > 0 ? [hop.tags.join(', ')] : []),
  ];
  return `${index + 1}. ${hop.name} · ${facts.join(' · ')}`;
}

function noHopsText(state: GameState, end: string): string {
  return state.scannedSystemIds.includes(courseEndId(state))
    ? `Every charted lane from ${end} leads back onto your course.`
    : `No lanes are charted from ${end} yet. Scan it when you arrive to chart them.`;
}

/** The numbered hops that may be added next, or why there are none. */
export function nextBlock(state: GameState): string {
  const end = systemNameOf(state, courseEndId(state));
  const hops = nextHops(state);
  if (hops.length === 0) return noHopsText(state, end);
  return [`Next from ${end}:`, ...hops.map(hopLine)].join('\n');
}

function whereLine(state: GameState): string {
  const destination = state.activeHop?.toNodeId;
  return destination === undefined
    ? `NAV · you are in ${systemNameOf(state, state.currentLocationId)}.`
    : `NAV · in transit to ${systemNameOf(state, destination)}.`;
}

function courseLines(state: GameState): readonly string[] {
  const anchor = systemNameOf(state, routeAnchorId(state));
  if (state.activeRoute.length === 0) return [`Course: empty. It starts at ${anchor}.`];
  const summary = courseSummary(state);
  const chain = [anchor, ...state.activeRoute.map((id) => systemNameOf(state, id))].join(' → ');
  const have = `You have ${formatWholeNumber(formatHudEnergy(state.currentEnergy))} EN`;
  return [
    `Course: ${chain} · ${plural(summary.legs.length, 'hop')} · ${lightYears(summary.totalDistanceLY)} · ${formatWholeNumber(summary.totalEnergyCost)} EN · ${formatDuration(summary.totalDurationSeconds)}`,
    summary.canAfford
      ? `${have} — enough.`
      : `${have} — short by ${formatEnergyNeeded(summary.energyShortfall)} EN.`,
  ];
}

function canScanHere(state: GameState): boolean {
  return (
    state.activeRoute.length === 0 &&
    !state.scannedSystemIds.includes(state.currentLocationId) &&
    SYSTEM_SCAN_PHASES.has(state.gamePhase) &&
    state.currentEnergy >= DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST
  );
}

function canWarpNow(state: GameState): boolean {
  const leg = courseSummary(state).legs.at(0);
  return (
    WARP_PHASES.has(state.gamePhase) && leg !== undefined && leg.energyCost <= state.currentEnergy
  );
}

/**
 * The phrases offered as buttons under a chart-planning reply. Each is a line the player may say
 * right now: a hop the engine would accept, a scan that charts lanes, the warp, or undo. A locked
 * screen offers none.
 */
export function navQuickPrompts(state: GameState): readonly string[] {
  if (lockReason(state) !== null) return [];
  const hops = nextHops(state)
    .slice(0, MAX_HOP_CHIPS)
    .map((hop) => `add ${hop.name}`);
  const onCourse = state.activeRoute.length > 0;
  return [
    ...hops,
    ...(canScanHere(state) ? ['scan'] : []),
    ...(canWarpNow(state) ? ['warp'] : []),
    ...(onCourse ? ['undo', 'new course'] : []),
  ].slice(0, MAX_CHIPS);
}

/** The NAV overview under `headline`: where the ship is, the course, and the next hops. */
export function navReply(state: GameState, headline?: string): CopilotReply {
  const lines = [
    ...(headline === undefined ? [] : [headline]),
    whereLine(state),
    ...courseLines(state),
    nextBlock(state),
  ];
  return { text: lines.join('\n'), quickPrompts: navQuickPrompts(state) };
}

export function planNav(state: GameState): CopilotPlan {
  return readOnlyPlan('Open the NAV panel', navReply(state));
}

export function planNext(state: GameState): CopilotPlan {
  return readOnlyPlan('List the next hops', {
    text: nextBlock(state),
    quickPrompts: navQuickPrompts(state),
  });
}

/** The lane between each pair of consecutive course stops, keyed by its sorted endpoints. */
function courseLaneKeys(state: GameState): ReadonlySet<string> {
  const chain = [routeAnchorId(state), ...state.activeRoute];
  return new Set(chain.slice(1).map((id, i) => laneKey(chain[i], id)));
}

function laneKey(a: string, b: string): string {
  return [a, b].sort().join('|');
}

function laneLine(state: GameState, edge: RouteEdge, onCourse: boolean): string {
  const [first, second] = [
    systemNameOf(state, edge.sourceId),
    systemNameOf(state, edge.targetId),
  ].sort((a, b) => a.localeCompare(b));
  const tag = laneTag(state, edge);
  const facts = [
    lightYears(edge.distanceLY),
    ...(tag === null ? [] : [tag]),
    ...(onCourse ? ['on course'] : []),
  ];
  return `${first} — ${second} · ${facts.join(' · ')}`;
}

function lanesAt(state: GameState, systemId: string, edges: readonly RouteEdge[]): CopilotPlan {
  const name = systemNameOf(state, systemId);
  const here = edges
    .filter((edge) => edge.sourceId === systemId || edge.targetId === systemId)
    .sort((a, b) => a.distanceLY - b.distanceLY);
  const onCourse = courseLaneKeys(state);
  const text =
    here.length === 0
      ? `No lanes are charted at ${name} yet. Scan it to chart them.`
      : [
          `Lanes at ${name} (${here.length}):`,
          ...here.map((edge) =>
            laneLine(state, edge, onCourse.has(laneKey(edge.sourceId, edge.targetId)))
          ),
        ].join('\n');
  return readOnlyPlan(`List the lanes at ${name}`, { text, quickPrompts: navQuickPrompts(state) });
}

/** Every charted lane once, or only those of `systemId`, with the distance in light-years. */
export function planLanes(state: GameState, systemId: string | null): CopilotPlan {
  const { edges } = buildKnownMapView(state);
  if (systemId !== null) return lanesAt(state, systemId, edges);
  const onCourse = courseLaneKeys(state);
  const lines = edges
    .map((edge) => laneLine(state, edge, onCourse.has(laneKey(edge.sourceId, edge.targetId))))
    .sort((a, b) => a.localeCompare(b));
  const text =
    lines.length === 0
      ? 'No lanes are charted yet. Say "scan" to chart the lanes of this system.'
      : [`Charted lanes (${lines.length}):`, ...lines].join('\n');
  return readOnlyPlan('List the charted lanes', { text, quickPrompts: navQuickPrompts(state) });
}

/** Empty the course and show where a new one can start; with nothing plotted, only show that. */
export function planNewCourse(state: GameState): CopilotPlan {
  const intent = 'Start a new course';
  const locked = lockReason(state);
  if (locked !== null) return blockedPlan(intent, locked);
  if (state.activeRoute.length === 0) {
    return readOnlyPlan(intent, navReply(state, 'No course is plotted. Pick your first stop.'));
  }
  return actionPlan(
    state,
    `${intent}: clear ${plural(state.activeRoute.length, 'stop')}`,
    [{ type: 'CLEAR_ROUTE' }],
    (next) => navReply(next, 'Course cleared. Pick your first stop.')
  );
}
