import {
  buildSectorBackdrop,
  type BackdropAnchor,
  type BackdropLane,
} from '@/engine/sectorBackdrop';
import { findShortestPath, routeAnchorId } from '@/engine/routeEngine';
import { getKnownUniverseSubgraph } from '@/engine/starMapDiscovery';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { colonyOnBody, earnedProfitSharePct, establishmentOf } from '@/engine/colony';
import { ELEMENTS } from '@/lib/elements';
import { marketAt } from '@/engine/portMarkets';
import {
  MAP_READOUT_MAX_ELEMENTS,
  type ElementKnowledge,
  type MapBodyColony,
  type MapBodyDetail,
  type MapElementReadout,
  type MapPortDetail,
  type MapSystemDetail,
  type StarMapDetail,
} from '@/lib/mapDetail';
import { lookup } from '@/lib/records';
import { pathLaneIds } from './contractFocusView';

type Knowledge = Pick<GameState, 'cargo' | 'discoveredElementIds'>;

const ATOMIC_NUMBER_BY_SYMBOL: ReadonlyMap<string, number> = new Map(
  ELEMENTS.map((element) => [element.symbol, element.atomicNumber])
);

/** Held in cargo beats discovered, which beats never seen. */
export function elementKnowledge(symbol: string, state: Knowledge): ElementKnowledge {
  if ((lookup(state.cargo, symbol) ?? 0) > 0) return 'held';
  const atomicNumber = ATOMIC_NUMBER_BY_SYMBOL.get(symbol);
  const seen = atomicNumber !== undefined && state.discoveredElementIds.includes(atomicNumber);
  return seen ? 'discovered' : 'undiscovered';
}

function readoutOf(symbols: readonly string[], state: Knowledge): MapElementReadout[] {
  return symbols.map((symbol) => ({ symbol, knowledge: elementKnowledge(symbol, state) }));
}

function bodyColony(state: GameState, bodyId: string): MapBodyColony | null {
  const colony = colonyOnBody(state, bodyId);
  if (colony) return { state: 'active', pct: colony.profitSharePct };
  const establishment = establishmentOf(state, bodyId);
  return establishment
    ? { state: 'building', pct: earnedProfitSharePct(establishment.progressSeconds) }
    : null;
}

function bodyDetail(body: CelestialBody, state: GameState): MapBodyDetail {
  const scanned = state.scannedBodyIds.includes(body.id);
  return {
    id: body.id,
    name: body.name,
    kind: body.kind,
    parentBodyId: body.parentBodyId,
    scanned,
    unsafe: scanned && body.safety === 'Unsafe',
    elements: readoutOf(scanned ? body.minableElements : body.resourceHints, state),
    colony: bodyColony(state, body.id),
  };
}

/** The port's bid for each element the player holds or has discovered, held ones first. */
function portDetail(systemId: string, state: GameState): MapPortDetail {
  const { prices } = marketAt(state.portMarkets, systemId);
  const known = ELEMENTS.flatMap((element) => {
    const knowledge = elementKnowledge(element.symbol, state);
    const price = lookup(prices, element.symbol);
    return knowledge === 'undiscovered' || !price
      ? []
      : [{ symbol: element.symbol, knowledge, bid: price.bid }];
  });
  const ranked = [
    ...known.filter((e) => e.knowledge === 'held'),
    ...known.filter((e) => e.knowledge === 'discovered'),
  ];
  return {
    elements: ranked.slice(0, MAP_READOUT_MAX_ELEMENTS),
    hiddenCount: Math.max(0, ranked.length - MAP_READOUT_MAX_ELEMENTS),
  };
}

function systemDetail(systemId: string, state: GameState): MapSystemDetail {
  const bodies = lookup(state.universeBodies, systemId) ?? [];
  const node = lookup(state.universeNodes, systemId);
  return {
    systemId,
    bodies: bodies.map((body) => bodyDetail(body, state)),
    hasMineable: bodies.some((body) => body.resourceHints.length > 0),
    port: node?.hasSpaceport ? portDetail(systemId, state) : null,
  };
}

/** Lanes on the shortest known path from the course anchor to each active contract's destination. */
export function contractEdgeIds(state: GameState): readonly string[] {
  const { knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  const anchor = routeAnchorId(state);
  const ids = new Set<string>();
  for (const contract of state.activeContracts) {
    const path = findShortestPath(knownEdges, anchor, contract.destinationSystemId) ?? [];
    pathLaneIds(knownEdges, path).forEach((id) => ids.add(id));
  }
  return [...ids];
}

function detailKeys(state: GameState): readonly unknown[] {
  return [
    state.originalSeed,
    state.universeNodes,
    state.universeEdges,
    state.universeBodies,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.scannedBodyIds,
    state.probeChartedEdgeIds,
    state.cargo,
    state.discoveredElementIds,
    state.activeContracts,
    routeAnchorId(state),
    state.colonies,
    state.colonyEstablishment?.bodyId,
    state.colonyEstablishment && earnedProfitSharePct(state.colonyEstablishment.progressSeconds),
  ];
}

let lastBuild: { keys: readonly unknown[]; detail: StarMapDetail } | null = null;

/** Every revealed system, scanned or not: the extent of the known galaxy. */
function revealedAnchors(state: GameState): readonly BackdropAnchor[] {
  return state.revealedNodeIds.flatMap((id) => {
    const node = lookup(state.universeNodes, id);
    return node ? [{ id, x: node.x, y: node.y }] : [];
  });
}

/** Charted lanes whose two ends are both revealed: the sky fills between them too. */
function revealedLanes(state: GameState): readonly BackdropLane[] {
  const { knownEdges, knownNodes } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  return knownEdges.flatMap((edge) => {
    const from = lookup(knownNodes, edge.sourceId);
    const to = lookup(knownNodes, edge.targetId);
    return from && to
      ? [{ id: edge.id, from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y } }]
      : [];
  });
}

/** Revealed systems whose bodies the player may see: only scanned ones expand. */
function buildDetail(state: GameState): StarMapDetail {
  const systems = state.scannedSystemIds
    .filter((id) => state.revealedNodeIds.includes(id))
    .map((id) => systemDetail(id, state));
  return {
    originalSeed: state.originalSeed,
    backdrop: buildSectorBackdrop(state.originalSeed, revealedAnchors(state), revealedLanes(state)),
    systems: Object.fromEntries(systems.map((system) => [system.systemId, system])),
    contractEdgeIds: contractEdgeIds(state),
  };
}

/**
 * Everything the Star Map's zoom tiers draw beyond nodes and lanes. The shell renders every
 * tick, so the last result is reused until one of the slices it reads actually changes.
 */
export function buildStarMapDetail(state: GameState): StarMapDetail {
  const keys = detailKeys(state);
  if (lastBuild?.keys.every((key, i) => Object.is(key, keys[i]))) return lastBuild.detail;
  const detail = buildDetail(state);
  lastBuild = { keys, detail };
  return detail;
}
