/** The map tools' results: the lanes of a path, the systems next door, and a map of the sector around a system. Every view ignores fog of war. */
import { findLaneEdge } from '@/engine/pirates';
import { findShortestPath } from '@/engine/routeEngine';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { RouteEdge } from '@/engine/mapTypes';
import { getEdgeTravelMetrics } from '@/engine/starMapDiscovery';
import { formatDuration } from '../game';
import { lookup } from '../records';
import { chartedLaneIds, neighborRows } from './sources/map';
import { round1, systemName, yn } from './sources/shared';
import type { DebugRow, DebugSource, DebugView, Parsed, ViewLayout } from './types';

export interface Shape {
  readonly one: string;
  readonly many: string;
  readonly columns: readonly string[];
  readonly header: string | null;
  readonly layout?: ViewLayout;
}

export function viewOfRows(shape: Shape, rows: readonly DebugRow[], line: string): DebugView {
  return {
    label: { one: shape.one, many: shape.many },
    layout: shape.layout ?? 'list',
    rows,
    columns: shape.columns,
    header: shape.header,
    page: 1,
    source: line,
  };
}

function legRow(state: GameState, leg: Leg, charted: ReadonlySet<string>): DebugRow {
  const { edge, from, to, hop } = leg;
  const trip = getEdgeTravelMetrics(edge.distanceLY);
  return {
    id: edge.id,
    name: `${systemName(state, from)} - ${systemName(state, to)}`,
    place: to,
    destPlace: to,
    systems: [from, to],
    fields: {
      hop,
      from,
      to,
      ly: round1(edge.distanceLY),
      energy: trip.energyCost,
      time: formatDuration(trip.durationSeconds),
      pirates: yn(edge.hasPirates),
      charted: yn(charted.has(edge.id)),
    },
  };
}

interface Leg {
  readonly edge: RouteEdge;
  readonly from: string;
  readonly to: string;
  readonly hop: number;
}

function legsOf(state: GameState, chain: readonly string[]): readonly Leg[] {
  return chain.slice(1).flatMap((to, at) => {
    const edge = findLaneEdge(state.universeEdges, chain[at], to);
    return edge === undefined ? [] : [{ edge, from: chain[at], to, hop: at + 1 }];
  });
}

function pathHeader(state: GameState, legs: readonly Leg[]): string {
  const trips = legs.map((leg) => getEdgeTravelMetrics(leg.edge.distanceLY));
  const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
  const ly = sum(legs.map((leg) => leg.edge.distanceLY));
  const first = systemName(state, legs[0].from);
  const last = systemName(state, legs[legs.length - 1].to);
  const hops = `${String(legs.length)} ${legs.length === 1 ? 'hop' : 'hops'}`;
  return `Path ${first} to ${last}: ${hops}, ${String(round1(ly))} ly, ${String(sum(trips.map((trip) => trip.energyCost)))} energy, ${formatDuration(sum(trips.map((trip) => trip.durationSeconds)))}.`;
}

function pathView(state: GameState, from: string, to: string, line: string): Parsed<DebugView> {
  if (from === to) {
    return {
      ok: false,
      error: `Both ends are ${systemName(state, from)}. Name two different systems, or one to go there from here.`,
    };
  }
  const chain = findShortestPath(state.universeEdges, from, to);
  const legs = chain === null ? [] : legsOf(state, chain);
  if (legs.length === 0) {
    return {
      ok: false,
      error: `No chain of lanes joins ${systemName(state, from)} and ${systemName(state, to)}. Run "debug check" to see whether the sector is connected.`,
    };
  }
  const charted = chartedLaneIds(state);
  const shape: Shape = {
    one: 'leg',
    many: 'legs',
    columns: ['hop', 'from', 'to', 'ly', 'energy', 'time', 'pirates', 'charted'],
    header: pathHeader(state, legs),
  };
  return {
    ok: true,
    value: viewOfRows(
      shape,
      legs.map((leg) => legRow(state, leg, charted)),
      line
    ),
  };
}

function neighborsView(state: GameState, systemId: string, line: string): Parsed<DebugView> {
  const rows = neighborRows(state, systemId);
  const shape: Shape = {
    one: 'neighbor',
    many: 'neighbors',
    columns: ['lane', 'ly', 'pirates', 'charted', 'port', 'revealed', 'scanned'],
    header: `Next to ${systemName(state, systemId)}:`,
  };
  return { ok: true, value: viewOfRows(shape, rows, line) };
}

interface Reach {
  readonly id: string;
  readonly depth: number;
  readonly parent: string | null;
  readonly lane: RouteEdge | null;
}

function adjacencyOf(edges: readonly RouteEdge[]): ReadonlyMap<string, readonly Reach[]> {
  const sides = edges.flatMap((edge) => [
    { from: edge.sourceId, edge, other: edge.targetId },
    { from: edge.targetId, edge, other: edge.sourceId },
  ]);
  const sorted = [...sides].sort(
    (a, b) => a.edge.distanceLY - b.edge.distanceLY || a.other.localeCompare(b.other)
  );
  return sorted.reduce((map, side) => {
    const reach: Reach = { id: side.other, depth: 0, parent: side.from, lane: side.edge };
    return map.set(side.from, [...(map.get(side.from) ?? []), reach]);
  }, new Map<string, readonly Reach[]>());
}

/** Every system within `hops` lanes of the centre, each found by its shortest way from it, in the order the map prints them. */
function reachFrom(state: GameState, center: string, hops: number): readonly Reach[] {
  const adjacency = adjacencyOf(state.universeEdges);
  const seen = new Map<string, Reach>([
    [center, { id: center, depth: 0, parent: null, lane: null }],
  ]);
  let frontier: readonly string[] = [center];
  for (let depth = 1; depth <= hops; depth++) {
    const next: string[] = [];
    for (const from of frontier) {
      for (const step of adjacency.get(from) ?? []) {
        if (seen.has(step.id)) continue;
        seen.set(step.id, { ...step, depth });
        next.push(step.id);
      }
    }
    frontier = next;
  }
  return [...seen.values()];
}

function inMapOrder(all: readonly Reach[], id: string): readonly Reach[] {
  const own = all.filter((reach) => reach.id === id);
  const children = all.filter((reach) => reach.parent === id);
  return [...own, ...children.flatMap((child) => inMapOrder(all, child.id))];
}

function mapLine(state: GameState, reach: Reach): string {
  const node = lookup(state.universeNodes, reach.id);
  const name = node === undefined || node.name === reach.id ? '' : ` (${node.name})`;
  const notes = [
    reach.lane === null
      ? null
      : `${String(round1(reach.lane.distanceLY))} ly from ${reach.parent ?? ''}`,
    node?.hasSpaceport === true ? 'port' : null,
    state.revealedNodeIds.includes(reach.id) ? null : 'hidden',
    state.currentLocationId === reach.id ? 'you are here' : null,
    reach.lane?.hasPirates === true ? 'pirates on the lane' : null,
  ].filter((note): note is string => note !== null);
  const text = `${reach.id}${name}${notes.length === 0 ? '' : `: ${notes.join(', ')}`}`;
  return `${'  '.repeat(reach.depth)}${text}`;
}

function mapView(state: GameState, center: string, hops: number, line: string): Parsed<DebugView> {
  const rows = inMapOrder(reachFrom(state, center, hops), center).map((reach): DebugRow => {
    const node = lookup(state.universeNodes, reach.id);
    return {
      id: reach.id,
      name: mapLine(state, reach),
      place: reach.id,
      systems: [reach.id],
      fields: {
        depth: reach.depth,
        port: yn(node?.hasSpaceport === true),
        revealed: yn(state.revealedNodeIds.includes(reach.id)),
      },
    };
  });
  const shape: Shape = {
    one: 'system',
    many: 'systems',
    columns: [],
    layout: 'tree',
    header: `Map around ${systemName(state, center)}, ${String(hops)} ${hops === 1 ? 'hop' : 'hops'}:`,
  };
  return { ok: true, value: viewOfRows(shape, rows, line) };
}

/** A map tool's rows, or the reason it cannot run. */
export function mapToolView(
  source: Extract<DebugSource, { readonly kind: 'path' | 'neighbors' | 'map' }>,
  state: GameState,
  line: string
): Parsed<DebugView> {
  switch (source.kind) {
    case 'path':
      return pathView(state, source.from, source.to, line);
    case 'neighbors':
      return neighborsView(state, source.system, line);
    case 'map':
      return mapView(state, source.center, source.hops, line);
  }
}
