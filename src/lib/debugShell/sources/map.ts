/** The map pieces: systems, lanes, pirated lanes, bodies and ports. Every row ignores fog of war. */
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { getKnownUniverseSubgraph } from '@/engine/starMapDiscovery';
import { lookup } from '../../records';
import type { DebugRow } from '../types';
import { listOrNone, round1, systemName, yn, type NounSource } from './shared';

function minablesOf(bodies: readonly CelestialBody[]): readonly string[] {
  return [...new Set(bodies.flatMap((body) => body.minableElements))];
}

function bodyLine(body: CelestialBody): string {
  return `${body.kind} ${body.name} (${body.id}): ${listOrNone(body.minableElements)}`;
}

function systemRow(state: GameState, node: StarNode): DebugRow {
  const bodies = lookup(state.universeBodies, node.id) ?? [];
  return {
    id: node.id,
    name: node.name,
    place: node.id,
    systems: [node.id],
    elements: minablesOf(bodies),
    fields: {
      port: yn(node.hasSpaceport),
      bodies: node.bodyCount,
      revealed: yn(state.revealedNodeIds.includes(node.id)),
      scanned: yn(state.scannedSystemIds.includes(node.id)),
      visited: yn(state.visitedSystemIds.includes(node.id)),
      frontier: yn(node.isFrontier),
      fee: node.dockingFeeCredits ?? 0,
      here: yn(state.currentLocationId === node.id),
      x: round1(node.x),
      y: round1(node.y),
    },
    detail: bodies.map(bodyLine),
  };
}

function laneRow(state: GameState, edge: RouteEdge, charted: ReadonlySet<string>): DebugRow {
  return {
    id: edge.id,
    name: `${systemName(state, edge.sourceId)} - ${systemName(state, edge.targetId)}`,
    place: edge.sourceId,
    destPlace: edge.targetId,
    systems: [edge.sourceId, edge.targetId],
    fields: {
      from: edge.sourceId,
      to: edge.targetId,
      ly: round1(edge.distanceLY),
      pirates: yn(edge.hasPirates),
      known: yn(state.knownPirateEdgeIds.includes(edge.id)),
      clear: yn(state.knownClearEdgeIds.includes(edge.id)),
      charted: yn(charted.has(edge.id)),
      probed: yn(state.probeChartedEdgeIds.includes(edge.id)),
    },
  };
}

/** The lanes the player's map shows: scanned or probed, or between two systems already revealed. */
export function chartedLaneIds(state: GameState): ReadonlySet<string> {
  const { knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  return new Set(knownEdges.map((edge) => edge.id));
}

function laneRows(state: GameState): readonly DebugRow[] {
  const charted = chartedLaneIds(state);
  return state.universeEdges.map((edge) => laneRow(state, edge, charted));
}

/** The systems one lane away from `systemId`, nearest first, each with the lane that reaches it. */
export function neighborRows(state: GameState, systemId: string): readonly DebugRow[] {
  const charted = chartedLaneIds(state);
  return state.universeEdges
    .filter((edge) => edge.sourceId === systemId || edge.targetId === systemId)
    .flatMap((edge) => {
      const other = edge.sourceId === systemId ? edge.targetId : edge.sourceId;
      const node = lookup(state.universeNodes, other);
      return node === undefined ? [] : [{ edge, row: systemRow(state, node) }];
    })
    .sort((a, b) => a.edge.distanceLY - b.edge.distanceLY || a.row.id.localeCompare(b.row.id))
    .map(({ edge, row }) => ({
      ...row,
      fields: {
        lane: edge.id,
        ly: round1(edge.distanceLY),
        pirates: yn(edge.hasPirates),
        charted: yn(charted.has(edge.id)),
        port: row.fields.port,
        revealed: row.fields.revealed,
        scanned: row.fields.scanned,
      },
    }));
}

function colonyStateOf(state: GameState, bodyId: string): string {
  if (state.colonies.some((colony) => colony.bodyId === bodyId)) return 'active';
  return state.colonyEstablishments.some((build) => build.bodyId === bodyId) ? 'building' : 'none';
}

function bodyRow(state: GameState, body: CelestialBody): DebugRow {
  return {
    id: body.id,
    name: body.name,
    place: body.id,
    systems: [body.systemId],
    elements: body.minableElements,
    fields: {
      system: body.systemId,
      kind: body.kind,
      parent: body.parentBodyId ?? 'none',
      minables: listOrNone(body.minableElements),
      scanned: yn(state.scannedBodyIds.includes(body.id)),
      landed: yn(state.landedBodyIds.includes(body.id)),
      colony: colonyStateOf(state, body.id),
    },
  };
}

function quoteLines(state: GameState, systemId: string): readonly string[] {
  const listings = lookup(state.portMarkets, systemId) ?? {};
  return Object.entries(listings).map(
    ([symbol, quote]) => `${symbol} bid ${String(quote.bid)} ask ${String(quote.ask)}`
  );
}

function portRow(state: GameState, node: StarNode): DebugRow {
  const quotes = quoteLines(state, node.id);
  return {
    id: node.id,
    name: node.name,
    place: node.id,
    systems: [node.id],
    elements: Object.keys(lookup(state.portMarkets, node.id) ?? {}),
    fields: {
      fee: node.dockingFeeCredits ?? 0,
      listings: quotes.length,
      revealed: yn(state.revealedNodeIds.includes(node.id)),
      visited: yn(state.visitedSystemIds.includes(node.id)),
      here: yn(state.currentLocationId === node.id),
    },
    detail: quotes,
  };
}

export const SYSTEMS: NounSource = {
  id: 'systems',
  singular: 'system',
  plural: 'systems',
  columns: ['port', 'safety', 'bodies', 'revealed', 'scanned', 'visited'],
  rows: (state) => Object.values(state.universeNodes).map((node) => systemRow(state, node)),
};

export const LANES: NounSource = {
  id: 'lanes',
  singular: 'lane',
  plural: 'lanes',
  columns: ['from', 'to', 'ly', 'pirates', 'charted'],
  rows: laneRows,
};

export const PIRATES: NounSource = {
  id: 'pirates',
  singular: 'pirated lane',
  plural: 'pirated lanes',
  columns: ['from', 'to', 'ly', 'known', 'charted'],
  rows: (state) => laneRows(state).filter((row) => row.fields.pirates === 'yes'),
};

export const BODIES: NounSource = {
  id: 'bodies',
  singular: 'body',
  plural: 'bodies',
  columns: ['system', 'kind', 'safety', 'minables', 'scanned'],
  rows: (state) =>
    Object.values(state.universeBodies)
      .flat()
      .map((body) => bodyRow(state, body)),
};

export const PORTS: NounSource = {
  id: 'ports',
  singular: 'port',
  plural: 'ports',
  columns: ['fee', 'listings', 'revealed', 'visited'],
  rows: (state) =>
    Object.values(state.universeNodes)
      .filter((node) => node.hasSpaceport)
      .map((node) => portRow(state, node)),
};
