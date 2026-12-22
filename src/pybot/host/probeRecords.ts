import type { ProbeDirection, ProbeStatus, ProbeTierId } from '@/engine/probe.types';
import type { Host, ProbeHostApi } from '../vm/state';
import { boolValue, listValue, NONE, strValue, type Value } from '../vm/values';
import { count, flag, listOf, optionalOf, real, recordOf, stringsOf, text } from './fields';

const COMPASS_ORDER: readonly ProbeDirection[] = Object.freeze([
  'N',
  'NE',
  'E',
  'SE',
  'S',
  'SW',
  'W',
  'NW',
]);

/** Fog-safe snapshot of one celestial body in the probe's current system. */
export interface ProbeBodySnapshot {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly scanned: boolean;
  /** Stripped by fog projection unless `scanned === true`. */
  readonly safety?: string | null;
  /** Stripped by fog projection unless `scanned === true`. */
  readonly elements?: readonly string[];
  /** Stripped by fog projection unless `scanned === true`. */
  readonly elementsCataloged?: boolean;
}

/** Fog-safe snapshot of one outgoing hyperlane from the probe's current system. */
export interface ProbeEdgeSnapshot {
  readonly edgeId: string;
  readonly toNodeId: string;
  readonly bearing: ProbeDirection;
  readonly distanceLY: number;
  /** True when the edge is already revealed to the player before this system is scanned. */
  readonly revealed: boolean;
}

/** Pure input snapshot for one probe turn evaluation (language-blind and strictly fog-projected). */
export interface ProbeHostContext {
  readonly probeId: string;
  readonly tierId: ProbeTierId;
  readonly status: ProbeStatus;
  readonly direction: ProbeDirection;
  readonly resolvedDirection: ProbeDirection;
  readonly currentNodeId: string;
  readonly currentSystemScanned: boolean;
  readonly remainingRangeLY: number;
  readonly maxRangeLY: number;
  readonly visitedNodeIds: readonly string[];
  readonly turnIndex: number;
  readonly currentSystemBodies: readonly ProbeBodySnapshot[];
  readonly outgoingEdges: readonly ProbeEdgeSnapshot[];
}

function visibleEdges(context: ProbeHostContext): readonly ProbeEdgeSnapshot[] {
  return context.currentSystemScanned
    ? context.outgoingEdges
    : context.outgoingEdges.filter((edge) => edge.revealed);
}

/** Strictly fog-safe body record: unscanned bodies NEVER leak safety, elements, or catalog status. */
function projectBody(body: ProbeBodySnapshot): Value {
  return recordOf('body', {
    id: text(body.id),
    name: text(body.name),
    kind: text(body.kind),
    scanned: flag(body.scanned),
    safety: body.scanned ? optionalOf(body.safety ?? null, text) : NONE,
    elements: body.scanned ? stringsOf(body.elements ?? []) : listValue([]),
    elements_cataloged: flag(body.scanned && body.elementsCataloged === true),
  });
}

function projectKnownBodies(context: ProbeHostContext): Value {
  return context.currentSystemScanned
    ? listOf(context.currentSystemBodies, projectBody)
    : listValue([]);
}

function projectAvailableBearings(context: ProbeHostContext): Value {
  const seen = new Set(visibleEdges(context).map((edge) => edge.bearing));
  const ordered = COMPASS_ORDER.filter((bearing) => seen.has(bearing));
  return listValue(ordered.map(strValue));
}

function projectCanAffordHop(context: ProbeHostContext, edgeId: string): Value {
  const found = visibleEdges(context).find((edge) => edge.edgeId === edgeId);
  return boolValue(found !== undefined && context.remainingRangeLY >= found.distanceLY);
}

function projectPingStatus(context: ProbeHostContext): Value {
  return recordOf('probe_status', {
    id: text(context.probeId),
    tier: text(context.tierId),
    status: text(context.status),
    direction: text(context.direction),
    resolved_direction: text(context.resolvedDirection),
    current_node: text(context.currentNodeId),
    system_scanned: flag(context.currentSystemScanned),
    remaining_range: real(context.remainingRangeLY),
    max_range: real(context.maxRangeLY),
    turn_index: count(context.turnIndex),
  });
}

/** Builds the strictly fog-safe `ProbeHostApi` bound to `pybot.{telemetry,sensors,nav}`. */
export function probeApiOf(context: ProbeHostContext): ProbeHostApi {
  return {
    pingStatus: () => projectPingStatus(context),
    remainingRange: () => real(context.remainingRangeLY),
    visitedSystems: () => stringsOf(context.visitedNodeIds),
    currentNode: () => text(context.currentNodeId),
    knownBodies: () => projectKnownBodies(context),
    availableBearings: () => projectAvailableBearings(context),
    canAffordHop: (edgeId) => projectCanAffordHop(context, edgeId),
  };
}

/** Builds a pure VM `Host` for a Recon Probe turn (no ship globals or ship queries exposed). */
export function probeHostOf(context: ProbeHostContext): Host {
  return {
    global: () => undefined,
    query: () => NONE,
    probe: probeApiOf(context),
  };
}
