/**
 * Star-system layout for the universe generator: seeded node coordinates and
 * the connected hyperlane graph (MST + quota fill). Pure TypeScript.
 */
import type { RouteEdge } from './mapTypes';
import { createScopedRng, type SeededRng } from './codexNaming';
import {
  DISCOVERY_CONSTANTS,
  enforceNonOverlappingCoordinates,
  getSystemNeighborQuota,
} from './starMapDiscovery';
export interface Coord {
  readonly x: number;
  readonly y: number;
}

export interface RawNodeDraft extends Coord {
  readonly id: string;
  readonly radialRing: number; // 0 = Sol, 1 = inner, 2 = mid, 3 = deep sector
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function distanceBetweenCoords(a: Coord, b: Coord): number {
  return roundOneDecimal(Math.hypot(a.x - b.x, a.y - b.y));
}

export function dedupeStrings(items: readonly string[]): readonly string[] {
  return Array.from(new Set(items));
}

function isFarEnough(candidate: Coord, placed: readonly Coord[], minSpacing: number): boolean {
  return placed.every(
    (node) => Math.hypot(candidate.x - node.x, candidate.y - node.y) >= minSpacing
  );
}

function resolveValidCoord(
  baseRadius: number,
  baseAngle: number,
  existing: readonly RawNodeDraft[],
  minSpacing: number,
  attempt = 0
): Coord {
  const radius = baseRadius + attempt * 0.85;
  const angle = baseAngle + attempt * 0.37;
  const candidate = {
    x: roundOneDecimal(radius * Math.cos(angle)),
    y: roundOneDecimal(radius * Math.sin(angle)),
  };
  const valid = isFarEnough(candidate, existing, minSpacing) || attempt >= 32;
  return valid
    ? candidate
    : resolveValidCoord(baseRadius, baseAngle, existing, minSpacing, attempt + 1);
}

function radialRingForIndex(index: number, totalSystems: number): number {
  const progress = index / Math.max(1, totalSystems - 1);
  return progress < 0.25 ? 1 : progress < 0.65 ? 2 : 3;
}

function baseRadiusForRing(radialRing: number, rng: SeededRng): number {
  if (radialRing === 1) return 3.2 + rng() * 3.2;
  if (radialRing === 2) return 6.4 + rng() * 4.6;
  return 11.0 + rng() * 5.0;
}

/** Hyperlane reach used while placing: leaves headroom under MAX_EDGE_DISTANCE_LY for relaxation. */
const TETHER_GAPS_LY: readonly number[] = [6.4, 5.8, 5.2, 4.6, 4.0, 3.4, 3.0];

/**
 * Keeps every system within hyperlane reach of an already-placed one: a candidate
 * that landed too far from the cluster is pulled toward its nearest neighbor
 * (first gap that still respects the minimum spacing wins).
 */
function tetherToCluster(
  candidate: Coord,
  existing: readonly RawNodeDraft[],
  minSpacing: number
): Coord {
  const nearest = existing.reduce<RawNodeDraft | null>(
    (best, node) =>
      best === null ||
      Math.hypot(candidate.x - node.x, candidate.y - node.y) <
        Math.hypot(candidate.x - best.x, candidate.y - best.y)
        ? node
        : best,
    null
  );
  if (nearest === null) return candidate;
  const dist = Math.hypot(candidate.x - nearest.x, candidate.y - nearest.y);
  if (dist <= TETHER_GAPS_LY[0] || dist === 0) return candidate;
  const pulledAt = (gap: number): Coord => ({
    x: roundOneDecimal(nearest.x + ((candidate.x - nearest.x) * gap) / dist),
    y: roundOneDecimal(nearest.y + ((candidate.y - nearest.y) * gap) / dist),
  });
  const gap = TETHER_GAPS_LY.find((g) => isFarEnough(pulledAt(g), existing, minSpacing));
  return gap === undefined ? candidate : pulledAt(gap);
}

function placeNode(
  index: number,
  existing: readonly RawNodeDraft[],
  totalSystems: number,
  minSpacing: number,
  rng: SeededRng
): RawNodeDraft {
  if (index === 0) return { id: 'sol', x: 0, y: 0, radialRing: 0 };
  const radialRing = radialRingForIndex(index, totalSystems);
  const baseRadius = baseRadiusForRing(radialRing, rng);
  // Golden-angle spiral keeps successive systems spread around the sector.
  const baseAngle = (index * 2.399963229728653 + rng() * 0.45) % (Math.PI * 2);
  const coord = tetherToCluster(
    resolveValidCoord(baseRadius, baseAngle, existing, minSpacing),
    existing,
    minSpacing
  );
  return {
    id: `sys-${String(index).padStart(3, '0')}`,
    x: coord.x,
    y: coord.y,
    radialRing,
  };
}

/**
 * Generates deterministic, non-overlapping star system coordinates outward from
 * Sol (0, 0). Candidate placement avoids collisions up front; a final relaxation
 * pass guarantees every pair is at least `MIN_LAYOUT_SPACING_LY` apart.
 */
export function generateNodeCoordinates(
  originalSeed: string,
  totalSystems: number
): readonly RawNodeDraft[] {
  const rng = createScopedRng(`${originalSeed}::sector-layout`);
  const minSpacing = DISCOVERY_CONSTANTS.MIN_LAYOUT_SPACING_LY;
  const placed = Array.from({ length: totalSystems }).reduce<readonly RawNodeDraft[]>(
    (acc, _, idx) => [...acc, placeNode(idx, acc, totalSystems, minSpacing, rng)],
    []
  );
  const spaced = enforceNonOverlappingCoordinates(
    Object.fromEntries(placed.map((draft) => [draft.id, draft]))
  );
  return placed.map((draft) => spaced[draft.id]);
}

// ── Connected Hyperlane Graph (1..5 outgoing links per system) ───────────────

interface NodePair {
  readonly from: RawNodeDraft;
  readonly to: RawNodeDraft;
  readonly dist: number;
}

const SOL_ID = 'sol';

function hasEdgeBetween(edgeList: readonly RouteEdge[], aId: string, bId: string): boolean {
  return edgeList.some(
    (e) => (e.sourceId === aId && e.targetId === bId) || (e.sourceId === bId && e.targetId === aId)
  );
}

function degreeOf(edgeList: readonly RouteEdge[], nodeId: string): number {
  return edgeList.filter((e) => e.sourceId === nodeId || e.targetId === nodeId).length;
}

/**
 * Maximum degree a node may reach. Sol is capped at its seeded 1..5 quota so its
 * starter horizon is exactly that many neighbors; every other system may link to
 * up to `MAX_OUTGOING_EDGES`.
 */
function degreeCapFor(originalSeed: string, nodeId: string): number {
  return nodeId === SOL_ID
    ? getSystemNeighborQuota(originalSeed, SOL_ID)
    : DISCOVERY_CONSTANTS.MAX_OUTGOING_EDGES;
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

interface MstAcc {
  readonly connectedIds: ReadonlySet<string>;
  readonly edges: readonly RouteEdge[];
}

/**
 * Prim's Minimum Spanning Tree rooted at 'sol' — guarantees reachability while
 * respecting each node's degree cap. A freshly attached node always has spare
 * capacity, so the tree can never stall.
 */
function buildMstEdges(
  originalSeed: string,
  drafts: readonly RawNodeDraft[]
): readonly RouteEdge[] {
  const initial: MstAcc = { connectedIds: new Set([drafts[0].id]), edges: [] };
  return Array.from({ length: drafts.length - 1 }).reduce<MstAcc>((acc) => {
    const anchors = drafts.filter(
      (d) =>
        acc.connectedIds.has(d.id) && degreeOf(acc.edges, d.id) < degreeCapFor(originalSeed, d.id)
    );
    const unconnected = drafts.filter((d) => !acc.connectedIds.has(d.id));
    const best = findNearestPair(anchors, unconnected);
    if (best === null) return acc;
    return {
      connectedIds: new Set([...acc.connectedIds, best.to.id]),
      edges: [...acc.edges, makeEdge(best.from, best.to, best.dist)],
    };
  }, initial).edges;
}

function nearestLinkableNeighbor(
  originalSeed: string,
  node: RawNodeDraft,
  drafts: readonly RawNodeDraft[],
  edges: readonly RouteEdge[]
): NodePair | null {
  const candidates = drafts.filter(
    (other) =>
      other.id !== node.id &&
      !hasEdgeBetween(edges, node.id, other.id) &&
      distanceBetweenCoords(node, other) <= DISCOVERY_CONSTANTS.MAX_EDGE_DISTANCE_LY &&
      degreeOf(edges, other.id) < degreeCapFor(originalSeed, other.id)
  );
  return nearestPairFor(node, candidates);
}

/** Adds the nearest in-range links until `node` reaches its seeded neighbor quota. */
function fillNodeToQuota(
  originalSeed: string,
  node: RawNodeDraft,
  drafts: readonly RawNodeDraft[],
  edges: readonly RouteEdge[]
): readonly RouteEdge[] {
  const quota = Math.min(
    getSystemNeighborQuota(originalSeed, node.id),
    degreeCapFor(originalSeed, node.id)
  );
  if (degreeOf(edges, node.id) >= quota) return edges;
  const pair = nearestLinkableNeighbor(originalSeed, node, drafts, edges);
  if (pair === null) return edges;
  return fillNodeToQuota(originalSeed, node, drafts, [
    ...edges,
    makeEdge(pair.to, pair.from, pair.dist),
  ]);
}

/**
 * Builds a guaranteed-connected hyperlane graph: an MST backbone plus seeded
 * local links so every system ends with 1..5 neighbors at varied distances
 * (`MIN_EDGE_DISTANCE_LY`..`MAX_EDGE_DISTANCE_LY` where geometry allows).
 * Purely immutable.
 */
export function generateConnectedEdges(
  originalSeed: string,
  drafts: readonly RawNodeDraft[]
): readonly RouteEdge[] {
  if (drafts.length <= 1) return [];
  return drafts.reduce<readonly RouteEdge[]>(
    (edges, node) => fillNodeToQuota(originalSeed, node, drafts, edges),
    buildMstEdges(originalSeed, drafts)
  );
}
