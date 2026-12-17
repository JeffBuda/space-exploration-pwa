/**
 * Connected hyperlane graph for clustered star systems: a spanning tree plus
 * local loops inside each cluster (see `universeClusters.ts` for placement),
 * and sparse 1–2-lane bridges between adjacent clusters so the whole sector
 * stays reachable from Sol. Pure TypeScript — zero array mutations.
 */
import type { RouteEdge } from './mapTypes';
import {
  buildClusterSpecs,
  distanceBetweenCoords,
  BASE_INTRA_SPACING_LY,
  type ClusterSpec,
  type RawNodeDraft,
} from './universeClusters';
import { createScopedRng, randomIntInclusive, type SeededRng } from './codexNaming';
import { UNIVERSE_LAYOUT } from './constants';
import { DISCOVERY_CONSTANTS, getSystemNeighborQuota } from './starMapDiscovery';

export { buildClusterSpecs, generateNodeCoordinates } from './universeClusters';
export type { ClusterSpec, Coord, RawNodeDraft } from './universeClusters';

/** Local loop lanes reach this many baseline spacings, scaled by the cluster multiplier. */
const LOCAL_LOOP_RADIUS_FACTOR = 3;
const LOOP_EDGE_PROBABILITY = 0.52;
const EXTRA_BRIDGE_PROBABILITY = 0.65;
const MAX_BRIDGES_PER_CLUSTER_PAIR = 2;
/** Centroids closer than this (20x the baseline cluster distance) may gain a second bridge lane. */
const ADJACENT_CENTROID_GAP_LY =
  UNIVERSE_LAYOUT.BASE_SYSTEM_SPACING_LY * UNIVERSE_LAYOUT.CLUSTER_DISTANCE_SCALE * 20;
/** Intra-cluster degree soft cap for non-Sol systems, leaving headroom for a bridge. */
const INTRA_DEGREE_SOFT_CAP = 4;
const SOL_ID = 'sol';

export function dedupeStrings(items: readonly string[]): readonly string[] {
  return Array.from(new Set(items));
}

// ── 3. Intra-cluster loops + sparse inter-cluster bridges (1–2 per pair) ─────

interface NodePair {
  readonly from: RawNodeDraft;
  readonly to: RawNodeDraft;
  readonly dist: number;
}

function hasEdgeBetween(edgeList: readonly RouteEdge[], aId: string, bId: string): boolean {
  return edgeList.some(
    (e) => (e.sourceId === aId && e.targetId === bId) || (e.sourceId === bId && e.targetId === aId)
  );
}

function degreeOf(edgeList: readonly RouteEdge[], nodeId: string): number {
  return edgeList.filter((e) => e.sourceId === nodeId || e.targetId === nodeId).length;
}

/**
 * Hard degree cap: Sol is capped at its seeded 1..5 quota so its starter
 * horizon is exactly that many neighbors; every other system may link to up
 * to `MAX_OUTGOING_EDGES`. Non-Sol systems use a softer intra-cluster cap so
 * a bridge lane always has headroom.
 */
function degreeCapFor(originalSeed: string, nodeId: string): number {
  return nodeId === SOL_ID
    ? getSystemNeighborQuota(originalSeed, SOL_ID)
    : DISCOVERY_CONSTANTS.MAX_OUTGOING_EDGES;
}

function intraSoftCapFor(originalSeed: string, nodeId: string): number {
  return nodeId === SOL_ID
    ? degreeCapFor(originalSeed, nodeId)
    : Math.min(INTRA_DEGREE_SOFT_CAP, degreeCapFor(originalSeed, nodeId));
}

function makeEdge(a: RawNodeDraft, b: RawNodeDraft, dist: number): RouteEdge {
  return {
    id: `${a.id}--${b.id}`,
    sourceId: a.id,
    targetId: b.id,
    distanceLY: Math.max(DISCOVERY_CONSTANTS.MIN_EDGE_DISTANCE_LY, dist),
    hasPirates: false,
  };
}

function nearestPairFor(
  candidate: RawNodeDraft,
  anchors: readonly RawNodeDraft[]
): NodePair | null {
  return anchors.reduce<NodePair | null>((innerBest, anchor) => {
    const dist = distanceBetweenCoords(anchor, candidate);
    return innerBest === null || dist < innerBest.dist
      ? { from: anchor, to: candidate, dist }
      : innerBest;
  }, null);
}

function findNearestPair(
  anchors: readonly RawNodeDraft[],
  unconnected: readonly RawNodeDraft[]
): NodePair | null {
  return unconnected.reduce<NodePair | null>((best, candidate) => {
    const nearest = nearestPairFor(candidate, anchors);
    if (nearest === null) return best;
    return best === null || nearest.dist < best.dist ? nearest : best;
  }, null);
}

interface ClusterTreeAcc {
  readonly connected: readonly RawNodeDraft[];
  readonly edges: readonly RouteEdge[];
}

function connectSingleCluster(
  originalSeed: string,
  rng: SeededRng,
  cluster: ClusterSpec,
  members: readonly RawNodeDraft[]
): readonly RouteEdge[] {
  if (members.length <= 1) return [];

  const treeStep = (acc: ClusterTreeAcc): ClusterTreeAcc => {
    const unconnected = members.filter((m) => !acc.connected.some((c) => c.id === m.id));
    if (unconnected.length === 0) return acc;
    const anchorsAtCap = (capFor: (node: RawNodeDraft) => number): readonly RawNodeDraft[] =>
      acc.connected.filter((anchor) => degreeOf(acc.edges, anchor.id) < capFor(anchor));
    const softAnchors = anchorsAtCap((node) => intraSoftCapFor(originalSeed, node.id));
    const hardAnchors = anchorsAtCap((node) => degreeCapFor(originalSeed, node.id));
    const anchors =
      softAnchors.length > 0 ? softAnchors : hardAnchors.length > 0 ? hardAnchors : acc.connected;
    const best = findNearestPair(anchors, unconnected);
    if (best === null) return acc;
    return {
      connected: [...acc.connected, best.to],
      edges: [...acc.edges, makeEdge(best.from, best.to, best.dist)],
    };
  };

  const tree = Array.from({ length: members.length - 1 }).reduce<ClusterTreeAcc>(
    (acc) => treeStep(acc),
    { connected: [members[0]], edges: [] }
  );

  const maxLocalEdgeDist =
    BASE_INTRA_SPACING_LY * LOCAL_LOOP_RADIUS_FACTOR * cluster.spacingMultiplier;
  const loopPairs = members.flatMap((nodeA, idx) =>
    members
      .slice(idx + 1)
      .filter((nodeB) => distanceBetweenCoords(nodeA, nodeB) <= maxLocalEdgeDist)
      .map((nodeB) => ({ from: nodeA, to: nodeB }))
  );

  return loopPairs.reduce<readonly RouteEdge[]>((accEdges, pair) => {
    if (hasEdgeBetween(accEdges, pair.from.id, pair.to.id)) return accEdges;
    if (degreeOf(accEdges, pair.from.id) >= intraSoftCapFor(originalSeed, pair.from.id)) {
      return accEdges;
    }
    if (degreeOf(accEdges, pair.to.id) >= intraSoftCapFor(originalSeed, pair.to.id)) {
      return accEdges;
    }
    const dist = distanceBetweenCoords(pair.from, pair.to);
    return rng() < LOOP_EDGE_PROBABILITY
      ? [...accEdges, makeEdge(pair.from, pair.to, dist)]
      : accEdges;
  }, tree.edges);
}

function findClosestPairBetweenClusters(
  originalSeed: string,
  aMembers: readonly RawNodeDraft[],
  bMembers: readonly RawNodeDraft[],
  existingEdges: readonly RouteEdge[],
  useDegreeCaps: boolean
): NodePair | null {
  const capOk = (node: RawNodeDraft): boolean =>
    !useDegreeCaps || degreeOf(existingEdges, node.id) < degreeCapFor(originalSeed, node.id);
  return aMembers.reduce<NodePair | null>((bestA, nodeA) => {
    if (!capOk(nodeA)) return bestA;
    const bestForA = bMembers.reduce<NodePair | null>((bestB, nodeB) => {
      if (!capOk(nodeB) || hasEdgeBetween(existingEdges, nodeA.id, nodeB.id)) return bestB;
      const dist = distanceBetweenCoords(nodeA, nodeB);
      return bestB === null || dist < bestB.dist ? { from: nodeA, to: nodeB, dist } : bestB;
    }, null);
    if (bestForA === null) return bestA;
    return bestA === null || bestForA.dist < bestA.dist ? bestForA : bestA;
  }, null);
}

function countBridgesBetween(
  edges: readonly RouteEdge[],
  clusterById: ReadonlyMap<string, number>,
  clusterAId: number,
  clusterBId: number
): number {
  return edges.filter((edge) => {
    const srcCluster = clusterById.get(edge.sourceId);
    const dstCluster = clusterById.get(edge.targetId);
    return (
      (srcCluster === clusterAId && dstCluster === clusterBId) ||
      (srcCluster === clusterBId && dstCluster === clusterAId)
    );
  }).length;
}

interface ClusterConnAcc {
  readonly linkedClusterIds: ReadonlySet<number>;
  readonly edges: readonly RouteEdge[];
}

function bridgeClusters(
  originalSeed: string,
  rng: SeededRng,
  clusters: readonly ClusterSpec[],
  drafts: readonly RawNodeDraft[],
  intraEdges: readonly RouteEdge[]
): readonly RouteEdge[] {
  if (clusters.length <= 1) return intraEdges;
  const clusterById = new Map(drafts.map((d) => [d.id, d.clusterId] as const));
  const membersOf = (clusterId: number): readonly RawNodeDraft[] =>
    drafts.filter((d) => d.clusterId === clusterId);
  const closestBridge = (
    aMembers: readonly RawNodeDraft[],
    bMembers: readonly RawNodeDraft[],
    edges: readonly RouteEdge[]
  ): NodePair | null =>
    findClosestPairBetweenClusters(originalSeed, aMembers, bMembers, edges, true) ??
    findClosestPairBetweenClusters(originalSeed, aMembers, bMembers, edges, false);

  const connectStep = (acc: ClusterConnAcc): ClusterConnAcc => {
    const linked = clusters.filter((c) => acc.linkedClusterIds.has(c.id));
    const unlinked = clusters.filter((c) => !acc.linkedClusterIds.has(c.id));
    const bestBridge = unlinked.reduce<{
      readonly targetClusterId: number;
      readonly pair: NodePair;
    } | null>((best, targetCluster) => {
      const targetMembers = membersOf(targetCluster.id);
      const candidate = linked.reduce<{
        readonly targetClusterId: number;
        readonly pair: NodePair;
      } | null>((innerBest, srcCluster) => {
        const pair = closestBridge(membersOf(srcCluster.id), targetMembers, acc.edges);
        if (pair === null) return innerBest;
        const wrapped = { targetClusterId: targetCluster.id, pair };
        return innerBest === null || wrapped.pair.dist < innerBest.pair.dist ? wrapped : innerBest;
      }, null);
      if (candidate === null) return best;
      return best === null || candidate.pair.dist < best.pair.dist ? candidate : best;
    }, null);
    if (bestBridge === null) return acc;
    return {
      linkedClusterIds: new Set([...acc.linkedClusterIds, bestBridge.targetClusterId]),
      edges: [
        ...acc.edges,
        makeEdge(bestBridge.pair.from, bestBridge.pair.to, bestBridge.pair.dist),
      ],
    };
  };

  const connectedPass = Array.from({ length: clusters.length - 1 }).reduce<ClusterConnAcc>(
    (acc) => connectStep(acc),
    { linkedClusterIds: new Set([clusters[0].id]), edges: intraEdges }
  );

  // At most 1–2 bridge lanes between any adjacent cluster pair.
  return clusters.reduce<readonly RouteEdge[]>((accEdges, clusterA, idxA) => {
    const membersA = membersOf(clusterA.id);
    return clusters.slice(idxA + 1).reduce<readonly RouteEdge[]>((innerEdges, clusterB) => {
      if (distanceBetweenCoords(clusterA.center, clusterB.center) > ADJACENT_CENTROID_GAP_LY) {
        return innerEdges;
      }
      const membersB = membersOf(clusterB.id);
      const existingCount = countBridgesBetween(innerEdges, clusterById, clusterA.id, clusterB.id);
      const quota = Math.min(
        MAX_BRIDGES_PER_CLUSTER_PAIR,
        randomIntInclusive(rng, 1, MAX_BRIDGES_PER_CLUSTER_PAIR)
      );
      const attempts = Math.max(0, quota - existingCount);
      return Array.from({ length: attempts }).reduce<readonly RouteEdge[]>((edgesNow) => {
        if (rng() >= EXTRA_BRIDGE_PROBABILITY) return edgesNow;
        const pair = closestBridge(membersA, membersB, edgesNow);
        return pair === null ? edgesNow : [...edgesNow, makeEdge(pair.from, pair.to, pair.dist)];
      }, innerEdges);
    }, accEdges);
  }, connectedPass.edges);
}

/** Tops Sol up to its seeded neighbor quota with its nearest unlinked systems. */
function fillSolToQuota(
  originalSeed: string,
  drafts: readonly RawNodeDraft[],
  edges: readonly RouteEdge[]
): readonly RouteEdge[] {
  const quota = getSystemNeighborQuota(originalSeed, SOL_ID);
  const sol = drafts.find((d) => d.id === SOL_ID);
  if (!sol) return edges;
  return Array.from({ length: quota }).reduce<readonly RouteEdge[]>((acc) => {
    if (degreeOf(acc, SOL_ID) >= quota) return acc;
    const pair = nearestPairFor(
      sol,
      drafts.filter(
        (other) =>
          other.id !== SOL_ID &&
          !hasEdgeBetween(acc, SOL_ID, other.id) &&
          degreeOf(acc, other.id) < degreeCapFor(originalSeed, other.id)
      )
    );
    return pair === null ? acc : [...acc, makeEdge(pair.from, pair.to, pair.dist)];
  }, edges);
}

/**
 * Builds the connected hyperlane graph for clustered drafts: a spanning tree
 * plus local loops inside each cluster, an MST of bridge lanes between
 * clusters (1–2 per adjacent pair), and Sol topped up to its seeded quota.
 * Purely immutable.
 */
export function generateConnectedEdges(
  originalSeed: string,
  drafts: readonly RawNodeDraft[]
): readonly RouteEdge[] {
  if (drafts.length <= 1) return [];
  const rng = createScopedRng(`${originalSeed}::clustered-edges`);
  const clusters = buildClusterSpecs(originalSeed, drafts.length);
  const intraEdges = clusters.flatMap((cluster) =>
    connectSingleCluster(
      originalSeed,
      rng,
      cluster,
      drafts.filter((d) => d.clusterId === cluster.id)
    )
  );
  const bridged = bridgeClusters(originalSeed, rng, clusters, drafts, intraEdges);
  return fillSolToQuota(originalSeed, drafts, bridged);
}
