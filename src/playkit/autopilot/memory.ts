import type { ContractListing, GameState } from '@/engine/gameStateMachine.types';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import { getEdgeTravelMetrics, getKnownUniverseSubgraph } from '@/engine/starMapDiscovery';
import type { RouteEdge } from '@/engine/mapTypes';
import { getPortMarket, type PortMarket } from '@/lib/market';
import { shortestPaths } from './graph';
import type { ContractPick, LegMetrics, PathTable } from './types';

type KnownSubgraph = ReturnType<typeof getKnownUniverseSubgraph>;

interface LastPick {
  readonly key: readonly unknown[];
  readonly pick: ContractPick | null;
}

/**
 * Speed-only caches. The state arrays are copy-on-write, so they stay the same object until the
 * map really changes and can key the caches. A cache hit never changes a decision.
 */
interface SolverCache {
  readonly subgraphs: WeakMap<object, WeakMap<object, KnownSubgraph>>;
  readonly tables: WeakMap<object, Map<string, PathTable>>;
  readonly boards: WeakMap<object, WeakMap<object, Map<string, readonly ContractListing[]>>>;
  readonly legs: WeakMap<object, Map<string, LegMetrics>>;
  readonly markets: Map<string, PortMarket>;
  readonly lastPick: { value: LastPick | null };
}

/**
 * Everything the autopilot remembers between steps. `takenContractIds` is the only part that
 * changes a decision: the Job Board re-offers a delivered contract, so the bot must not take it again.
 */
export interface AutopilotMemory {
  readonly takenContractIds: ReadonlySet<string>;
  readonly cache: SolverCache;
}

export function createAutopilotMemory(): AutopilotMemory {
  return {
    takenContractIds: new Set(),
    cache: {
      subgraphs: new WeakMap(),
      tables: new WeakMap(),
      boards: new WeakMap(),
      legs: new WeakMap(),
      markets: new Map(),
      lastPick: { value: null },
    },
  };
}

export function rememberContract(memory: AutopilotMemory, contractId: string): AutopilotMemory {
  return { ...memory, takenContractIds: new Set([...memory.takenContractIds, contractId]) };
}

export function knownSubgraph(state: GameState, memory: AutopilotMemory): KnownSubgraph {
  const { subgraphs } = memory.cache;
  const byScanned = subgraphs.get(state.revealedNodeIds) ?? new WeakMap();
  subgraphs.set(state.revealedNodeIds, byScanned);
  const cached = byScanned.get(state.scannedSystemIds);
  if (cached) return cached;
  const graph = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds
  );
  byScanned.set(state.scannedSystemIds, graph);
  return graph;
}

export function pathTable(
  edges: readonly RouteEdge[],
  source: string,
  memory: AutopilotMemory
): PathTable {
  const { tables } = memory.cache;
  const bySource = tables.get(edges) ?? new Map<string, PathTable>();
  tables.set(edges, bySource);
  const cached = bySource.get(source);
  if (cached) return cached;
  const table = shortestPaths(edges, source);
  bySource.set(source, table);
  return table;
}

export function legMetrics(
  state: GameState,
  fromId: string,
  toId: string,
  memory: AutopilotMemory
): LegMetrics {
  const { legs: cache } = memory.cache;
  const legs = cache.get(state.universeEdges) ?? new Map<string, LegMetrics>();
  cache.set(state.universeEdges, legs);
  const key = fromId < toId ? `${fromId}|${toId}` : `${toId}|${fromId}`;
  const cached = legs.get(key);
  if (cached) return cached;
  const edge = state.universeEdges.find(
    (e) =>
      (e.sourceId === fromId && e.targetId === toId) ||
      (e.sourceId === toId && e.targetId === fromId)
  );
  if (!edge) throw new Error(`No hyperlane ${fromId} ↔ ${toId}`);
  const metrics = getEdgeTravelMetrics(edge.distanceLY);
  legs.set(key, metrics);
  return metrics;
}

export function marketFor(state: GameState, systemId: string, memory: AutopilotMemory): PortMarket {
  const { markets } = memory.cache;
  const cached = markets.get(systemId);
  if (cached) return cached;
  const market = getPortMarket(state, systemId);
  markets.set(systemId, market);
  return market;
}

/** The fog-filtered board for a port, with the contracts already held removed. */
export function offersAt(
  state: GameState,
  systemId: string,
  memory: AutopilotMemory
): readonly ContractListing[] {
  const { boards } = memory.cache;
  const byScanned = boards.get(state.revealedNodeIds) ?? new WeakMap();
  boards.set(state.revealedNodeIds, byScanned);
  const bySystem =
    byScanned.get(state.scannedSystemIds) ?? new Map<string, readonly ContractListing[]>();
  byScanned.set(state.scannedSystemIds, bySystem);
  const board =
    bySystem.get(systemId) ??
    getAvailableContractsForPort({ ...state, activeContracts: [] }, systemId);
  bySystem.set(systemId, board);
  const held = new Set(state.activeContracts.map((c) => c.id));
  return board.filter((listing) => !held.has(listing.id));
}

export function lastPickSlot(memory: AutopilotMemory): { value: LastPick | null } {
  return memory.cache.lastPick;
}
