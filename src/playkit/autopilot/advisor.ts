import { sortedBy } from './order';

import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import type { StarNode } from '@/engine/mapTypes';
import { getKnownUniverseSubgraph } from '@/engine/starMapDiscovery';
import { shortestPaths } from './graph';
import { bodyWorth, scoreSurveyTarget } from './scoring';
import type { KnownMap } from './types';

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
    const score = scoreSurveyTarget(state, node, energyCost);
    return score > 0 ? [{ node, energyCost, score }] : [];
  });
  return sortedBy(found, (a, b) => b.score - a.score || (a.node.id < b.node.id ? -1 : 1));
}

/** Best scanned system by (what its bodies still offer) ÷ (energy cost + 1). */
export function bestSurveyTarget(state: GameState, map: KnownMap): string | null {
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

/** The local body most worth a visit: unscanned ones to scan, scanned ones with undiscovered elements. */
export function bestLocalBody(state: GameState, excludeBodyId?: string): CelestialBody | null {
  const bodies = state.universeBodies[state.currentLocationId] ?? [];
  let best: { body: CelestialBody; weight: number } | null = null;
  for (const body of bodies) {
    if (body.id === excludeBodyId) continue;
    const weight = bodyWorth(state, body);
    if (weight > 0 && (best === null || weight > best.weight)) best = { body, weight };
  }
  return best?.body ?? null;
}
