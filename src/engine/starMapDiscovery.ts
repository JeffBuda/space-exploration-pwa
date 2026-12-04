/**
 * Pure functional Star Map discovery, fog-of-war visibility, scan-to-reveal
 * (1..5 neighbors), and generator-time non-overlapping coordinate spacing.
 *
 * Strictly pure TypeScript: zero React, DOM, Date, or Math.random() calls,
 * and zero array/object mutations.
 *
 * Discovery model:
 *  - Sol starts known AND scanned, revealing its 1..5 direct neighbors.
 *  - Arriving at a system marks ONLY that system known (`revealArrivedSystemOnly`);
 *    its unvisited neighbors stay hidden under fog of war.
 *  - Scanning a system (`revealAdjacentOnSystemScan`) reveals its neighbors and
 *    the hyperlanes that connect them.
 *  - Visited and scanned systems are never `isFrontier` (`markSystemVisited`).
 *  - A hyperlane is charted (visible + routable) only when both ends are revealed
 *    AND at least one end is scanned; lanes out of an unscanned system stay hidden.
 *  - Pathfinding / rendering operate on `getKnownUniverseSubgraph` only.
 */
import { GAME_CONSTANTS } from './constants';
import { createScopedRng, type SeededRng } from './codexNaming';
import type { RouteEdge, StarNode } from './mapTypes';

export const DISCOVERY_CONSTANTS = {
  MIN_OUTGOING_EDGES: 1,
  MAX_OUTGOING_EDGES: 5,
  MIN_EDGE_DISTANCE_LY: 1.8,
  MAX_EDGE_DISTANCE_LY: 7.5,
  /** 2.8 LY * 24 px/LY = 67.2 px minimum center-to-center spacing (clears 44px hitbox + label). */
  MIN_LAYOUT_SPACING_LY: 2.8,
  /** Energy spent to scan a system (shared with the legacy frontier-chart cost). */
  SYSTEM_SCAN_ENERGY_COST: GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST,
} as const;

/** Anything with an id and a light-year position (StarNode and generator drafts). */
export interface PositionedNode {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

export interface KnownUniverseSubgraph {
  readonly knownNodes: Readonly<Record<string, StarNode>>;
  readonly knownEdges: readonly RouteEdge[];
}

function dedupeIds(ids: readonly string[]): readonly string[] {
  return Array.from(new Set(ids));
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Deterministic RNG scoped to `originalSeed` + `scope`. */
export function createDiscoveryRng(originalSeed: string, scope: string): SeededRng {
  return createScopedRng(`${originalSeed}::${scope}`);
}

/** Deterministic target neighbor count (1..5) for a given system node. */
export function getSystemNeighborQuota(originalSeed: string, systemId: string): number {
  const rng = createDiscoveryRng(originalSeed, `neighbor-quota:${systemId}`);
  const span = DISCOVERY_CONSTANTS.MAX_OUTGOING_EDGES - DISCOVERY_CONSTANTS.MIN_OUTGOING_EDGES + 1;
  return DISCOVERY_CONSTANTS.MIN_OUTGOING_EDGES + Math.floor(rng() * span);
}

/** Direct neighbor node IDs connected to `nodeId` by an undirected hyperlane edge. */
export function getDirectNeighborIds(
  nodeId: string,
  edges: readonly RouteEdge[]
): readonly string[] {
  const neighbors = edges.flatMap((edge) =>
    edge.sourceId === nodeId ? [edge.targetId] : edge.targetId === nodeId ? [edge.sourceId] : []
  );
  return dedupeIds(neighbors);
}

/**
 * Initial known & scanned state at new-game start: 'sol' is immediately known
 * AND pre-scanned, revealing its 1..5 adjacent systems.
 */
export function createInitialDiscoveryState(edges: readonly RouteEdge[]): {
  readonly revealedNodeIds: readonly string[];
  readonly scannedSystemIds: readonly string[];
} {
  return {
    revealedNodeIds: dedupeIds(['sol', ...getDirectNeighborIds('sol', edges)]),
    scannedSystemIds: ['sol'],
  };
}

/**
 * Arrival rule: arriving at a destination marks ONLY that destination as known —
 * its outgoing unknown neighbors stay hidden until the player scans.
 */
export function revealArrivedSystemOnly(
  revealedNodeIds: readonly string[],
  arrivedNodeId: string
): readonly string[] {
  return dedupeIds([...revealedNodeIds, arrivedNodeId]);
}

/**
 * Returns `universeNodes` with `systemId` marked visited: `isDiscovered: true`
 * and `isFrontier: false`. A visited or scanned system is never a frontier.
 * Immutable; the same reference is returned when nothing changes (or the id is
 * unknown), so callers can cheaply preserve referential equality.
 */
export function markSystemVisited(
  universeNodes: Readonly<Record<string, StarNode>>,
  systemId: string
): Readonly<Record<string, StarNode>> {
  const node = Object.prototype.hasOwnProperty.call(universeNodes, systemId)
    ? universeNodes[systemId]
    : undefined;
  if (!node || (node.isDiscovered && !node.isFrontier)) return universeNodes;
  return { ...universeNodes, [systemId]: { ...node, isDiscovered: true, isFrontier: false } };
}

/** Discovery fields that change when the ship arrives at (or returns to) a system. */
export interface ArrivalDiscoveryPatch {
  readonly revealedNodeIds: readonly string[];
  readonly universeNodes: Readonly<Record<string, StarNode>>;
}

/**
 * Full arrival rule: reveal ONLY the arrived system (never its neighbors) and
 * mark it visited so it can never render or behave as `[FRONTIER]`.
 */
export function applyArrivalDiscovery(
  universeNodes: Readonly<Record<string, StarNode>>,
  revealedNodeIds: readonly string[],
  arrivedNodeId: string
): ArrivalDiscoveryPatch {
  return {
    revealedNodeIds: revealArrivedSystemOnly(revealedNodeIds, arrivedNodeId),
    universeNodes: markSystemVisited(universeNodes, arrivedNodeId),
  };
}

/** Result of scanning a system: discovery ids plus the updated node records. */
export interface SystemScanResult {
  readonly revealedNodeIds: readonly string[];
  readonly scannedSystemIds: readonly string[];
  readonly newlyRevealedIds: readonly string[];
  readonly universeNodes: Readonly<Record<string, StarNode>>;
}

/**
 * System scan rule: scanning `systemId` marks it scanned (and no longer frontier)
 * and reveals its adjacent nodes (1..5 seeded neighbors) plus the connecting
 * hyperlanes. Unknown node IDs are ignored so `revealedNodeIds ⊆ universeNodes`
 * always holds.
 */
export function revealAdjacentOnSystemScan(
  universeNodes: Readonly<Record<string, StarNode>>,
  revealedNodeIds: readonly string[],
  scannedSystemIds: readonly string[],
  systemId: string,
  edges: readonly RouteEdge[]
): SystemScanResult {
  if (!Object.prototype.hasOwnProperty.call(universeNodes, systemId)) {
    return {
      revealedNodeIds: [...revealedNodeIds],
      scannedSystemIds: [...scannedSystemIds],
      newlyRevealedIds: [],
      universeNodes,
    };
  }
  const knownSet = new Set(revealedNodeIds);
  const validNeighbors = getDirectNeighborIds(systemId, edges).filter((id) =>
    Object.prototype.hasOwnProperty.call(universeNodes, id)
  );
  return {
    revealedNodeIds: dedupeIds([...revealedNodeIds, systemId, ...validNeighbors]),
    scannedSystemIds: dedupeIds([...scannedSystemIds, systemId]),
    newlyRevealedIds: validNeighbors.filter((id) => !knownSet.has(id)),
    universeNodes: markSystemVisited(universeNodes, systemId),
  };
}

/**
 * Fog-of-war subgraph selector: filters nodes and edges strictly to known systems
 * so pathfinding and UI rendering never traverse or expose unknown space.
 *
 * A hyperlane is only charted — visible AND routable — when both endpoints are
 * revealed AND at least one endpoint has been scanned (the lane was mapped from
 * that end). Outgoing lanes of an unscanned system, including a cross-lane
 * between two revealed-but-unscanned neighbors, stay hidden until a scan.
 */
export function getKnownUniverseSubgraph(
  universeNodes: Readonly<Record<string, StarNode>>,
  universeEdges: readonly RouteEdge[],
  revealedNodeIds: readonly string[],
  scannedSystemIds: readonly string[]
): KnownUniverseSubgraph {
  const knownSet = new Set(revealedNodeIds);
  const scannedSet = new Set(scannedSystemIds);
  return {
    knownNodes: Object.fromEntries(
      Object.entries(universeNodes).filter(([id]) => knownSet.has(id))
    ),
    knownEdges: universeEdges.filter(
      (edge) =>
        knownSet.has(edge.sourceId) &&
        knownSet.has(edge.targetId) &&
        (scannedSet.has(edge.sourceId) || scannedSet.has(edge.targetId))
    ),
  };
}

/** Subset of `GameState` the discovery invariants inspect. */
export interface DiscoveryInvariantState {
  readonly currentLocationId: string;
  readonly revealedNodeIds: readonly string[];
  readonly scannedSystemIds: readonly string[];
  readonly universeNodes: Readonly<Record<string, StarNode>>;
}

function assertSystemIsKnownNotFrontier(
  nodes: Readonly<Record<string, StarNode>>,
  systemId: string,
  label: string
): void {
  const node = Object.prototype.hasOwnProperty.call(nodes, systemId) ? nodes[systemId] : undefined;
  if (!node) throw new Error(`${label} "${systemId}" is missing from universeNodes`);
  if (node.isFrontier) throw new Error(`${label} "${systemId}" must not be isFrontier`);
  if (!node.isDiscovered) throw new Error(`${label} "${systemId}" must be isDiscovered`);
}

/**
 * Pure invariant check: the current system is revealed, discovered and never a
 * frontier; every scanned system is likewise discovered and non-frontier.
 * Throws a descriptive Error on the first violation; returns void otherwise.
 */
export function assertValidDiscoveryInvariants(state: DiscoveryInvariantState): void {
  if (!state.revealedNodeIds.includes(state.currentLocationId)) {
    throw new Error(`currentLocationId "${state.currentLocationId}" is not in revealedNodeIds`);
  }
  assertSystemIsKnownNotFrontier(state.universeNodes, state.currentLocationId, 'Current system');
  state.scannedSystemIds.forEach((id) =>
    assertSystemIsKnownNotFrontier(state.universeNodes, id, 'Scanned system')
  );
}

// ── Generator-time layout spacing ────────────────────────────────────────────

/** Rounding every coordinate to 0.1 LY can close a pair by up to ~0.142 LY. */
const ROUNDING_MARGIN_LY = 0.15;
const SOL_ID = 'sol';

interface Vec {
  readonly dx: number;
  readonly dy: number;
}

const ZERO_VEC: Vec = { dx: 0, dy: 0 };

/** Displacement that moves `self` away from `other` when closer than `spacing`. */
function separationFrom(
  self: PositionedNode,
  other: PositionedNode,
  selfIndex: number,
  otherIndex: number,
  spacing: number
): Vec {
  const dx = self.x - other.x;
  const dy = self.y - other.y;
  const dist = Math.hypot(dx, dy);
  if (dist >= spacing) return ZERO_VEC;
  // Coincident nodes: split along the x axis, ordered by index for antisymmetry.
  const [ux, uy] = dist > 0.001 ? [dx / dist, dy / dist] : [selfIndex < otherIndex ? -1 : 1, 0];
  // Sol is anchored, so its partner absorbs the whole correction.
  const share = other.id === SOL_ID ? 1 : 0.5;
  const push = (spacing - dist) * share;
  return { dx: ux * push, dy: uy * push };
}

function relaxOnce<T extends PositionedNode>(nodes: readonly T[], spacing: number): readonly T[] {
  return nodes.map((node, i) => {
    if (node.id === SOL_ID) return node;
    const total = nodes.reduce<Vec>((acc, other, j) => {
      if (i === j) return acc;
      const v = separationFrom(node, other, i, j, spacing);
      return { dx: acc.dx + v.dx, dy: acc.dy + v.dy };
    }, ZERO_VEC);
    return total.dx === 0 && total.dy === 0
      ? node
      : { ...node, x: node.x + total.dx, y: node.y + total.dy };
  });
}

function isFullySpaced(nodes: readonly PositionedNode[], spacing: number): boolean {
  return nodes.every((a, i) =>
    nodes.every((b, j) => j <= i || Math.hypot(a.x - b.x, a.y - b.y) >= spacing)
  );
}

/**
 * Pure iterative relaxation pass enforcing minimum Light-Year spacing across
 * generated nodes while keeping 'sol' anchored at (0, 0). Returns new objects;
 * inputs are never mutated. Final coordinates are rounded to 0.1 LY.
 */
export function enforceNonOverlappingCoordinates<T extends PositionedNode>(
  nodes: Readonly<Record<string, T>>,
  minSpacingLY: number = DISCOVERY_CONSTANTS.MIN_LAYOUT_SPACING_LY,
  maxPasses = 64
): Readonly<Record<string, T>> {
  const spacing = minSpacingLY + ROUNDING_MARGIN_LY;
  const initial: readonly T[] = Object.values(nodes);
  const relaxed = Array.from({ length: maxPasses }).reduce<readonly T[]>(
    (current) => (isFullySpaced(current, spacing) ? current : relaxOnce(current, spacing)),
    initial
  );
  return Object.fromEntries(
    relaxed.map((node) => [
      node.id,
      { ...node, x: roundOneDecimal(node.x), y: roundOneDecimal(node.y) },
    ])
  );
}

/**
 * Recomputes edge `distanceLY` after coordinate spacing so visual edge length,
 * travel duration, and energy cost stay 100% proportional.
 */
export function syncEdgeDistancesToCoordinates(
  nodes: Readonly<Record<string, PositionedNode>>,
  edges: readonly RouteEdge[]
): readonly RouteEdge[] {
  return edges.map((edge) => {
    const a = nodes[edge.sourceId];
    const b = nodes[edge.targetId];
    if (!a || !b) return edge;
    const raw = roundOneDecimal(Math.hypot(b.x - a.x, b.y - a.y));
    return { ...edge, distanceLY: Math.max(DISCOVERY_CONSTANTS.MIN_EDGE_DISTANCE_LY, raw) };
  });
}

/** Energy cost and travel duration for a hyperlane — both proportional to `distanceLY`. */
export function getEdgeTravelMetrics(distanceLY: number): {
  readonly distanceLY: number;
  readonly energyCost: number;
  readonly durationSeconds: number;
} {
  const minutes = Math.max(1, Math.round((distanceLY * GAME_CONSTANTS.SECONDS_PER_LY) / 60));
  return {
    distanceLY,
    energyCost: Math.ceil(distanceLY * GAME_CONSTANTS.ENERGY_PER_LY),
    durationSeconds: minutes * 60,
  };
}
