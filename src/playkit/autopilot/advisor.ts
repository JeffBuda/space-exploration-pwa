import { lookup } from '@/lib/records';
import { sortedBy } from './order';

import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import type { StarNode } from '@/engine/mapTypes';
import { getKnownUniverseSubgraph } from '@/engine/starMapDiscovery';
import { ELEMENTS } from '@/lib/elements';
import { pathTo, shortestPaths } from './graph';
import { scoreHintTarget, undiscoveredSymbols, weightOf } from './scoring';
import type { KnownMap } from './types';

export interface DestinationScore {
  readonly nodeId: string;
  readonly score: number;
  readonly weight: number;
  readonly newSymbols: readonly string[];
  readonly energyCost: number;
  readonly safety: StarNode['safety'];
  readonly path: readonly string[];
}

export type CodexStatus = 'discovered' | 'hinted' | 'unknown';

export function knownMapOf(state: GameState): KnownMap {
  const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds
  );
  return { nodes: knownNodes, table: shortestPaths(knownEdges, state.currentLocationId) };
}

interface Candidate {
  readonly node: StarNode;
  readonly energyCost: number;
  readonly score: number;
}

/** Revealed systems worth a trip, best first. Ties go to the lower node id. */
function candidates(state: GameState, map: KnownMap): Candidate[] {
  const found = Object.values(map.nodes).flatMap((node): Candidate[] => {
    const energyCost = map.table.dist.get(node.id);
    if (node.id === state.currentLocationId || energyCost === undefined) return [];
    const score = scoreHintTarget(state, node, energyCost);
    return score > 0 ? [{ node, energyCost, score }] : [];
  });
  return sortedBy(found, (a, b) => b.score - a.score || (a.node.id < b.node.id ? -1 : 1));
}

/** Best revealed system by (undiscovered rarity weight) ÷ (energy cost + 1). */
export function bestHintTarget(state: GameState, map: KnownMap): string | null {
  const ranked = candidates(state, map);
  return ranked.length > 0 ? ranked[0].node.id : null;
}

/** Nearest revealed system that has not been scanned yet (the fog-of-war frontier). */
export function nearestUnscanned(state: GameState, map: KnownMap): string | null {
  const scanned = new Set(state.scannedSystemIds);
  let best: { id: string; cost: number } | null = null;
  for (const node of Object.values(map.nodes)) {
    const cost = map.table.dist.get(node.id);
    if (scanned.has(node.id) || node.id === state.currentLocationId || cost === undefined) continue;
    if (best === null || cost < best.cost || (cost === best.cost && node.id < best.id)) {
      best = { id: node.id, cost };
    }
  }
  return best?.id ?? null;
}

export function rankDestinations(
  state: GameState,
  limit = 3,
  map: KnownMap = knownMapOf(state)
): readonly DestinationScore[] {
  return candidates(state, map)
    .slice(0, limit)
    .map(({ node, energyCost, score }) => {
      const newSymbols = undiscoveredSymbols(state, node.resourceHints);
      return {
        nodeId: node.id,
        score,
        weight: weightOf(newSymbols),
        newSymbols,
        energyCost,
        safety: node.safety,
        path: pathTo(map.table, state.currentLocationId, node.id),
      };
    });
}

/** The safe-or-not local body (by pre-scan hints) with the most undiscovered weight. */
export function bestLocalBody(state: GameState, excludeBodyId?: string): CelestialBody | null {
  const bodies = state.universeBodies[state.currentLocationId] ?? [];
  let best: { body: CelestialBody; weight: number } | null = null;
  for (const body of bodies) {
    if (body.id === excludeBodyId) continue;
    const weight = weightOf(undiscoveredSymbols(state, body.resourceHints));
    if (weight > 0 && (best === null || weight > best.weight)) best = { body, weight };
  }
  return best?.body ?? null;
}

/** Discovered elements, elements hinted by a revealed system, and the rest. */
export function codexStatus(state: GameState): Readonly<Record<number, CodexStatus>> {
  const discovered = new Set(state.discoveredElementIds);
  const hinted = new Set<string>();
  for (const id of state.revealedNodeIds) {
    for (const symbol of lookup(state.universeNodes, id)?.resourceHints ?? []) hinted.add(symbol);
  }
  return Object.fromEntries(
    ELEMENTS.map((e): [number, CodexStatus] => [
      e.atomicNumber,
      discovered.has(e.atomicNumber) ? 'discovered' : hinted.has(e.symbol) ? 'hinted' : 'unknown',
    ])
  );
}
