/**
 * Pure route engine for the Star Map.
 *
 * Enforces the single canonical route invariant: there is exactly one
 * active route and it is always anchored at `currentLocationId` —
 * the full chain is `[currentLocationId, ...activeRoute]`.
 *
 * All functions are side-effect free and have no React dependencies.
 */
import { lookup } from '@/lib/records';
import { lyToCanvasPx, travelLyFromMapLy } from './constants';
import { getEdgeTravelMetrics } from './starMapDiscovery';
import type { GameState } from './gameStateMachine.types';
import { traitsOf } from './phaseTraits';
import type {
  ActiveTransitVisual,
  EditModeSelectionResult,
  RouteEdge,
  RouteLeg,
  RouteSummary,
  StarNode,
} from './mapTypes';

// ── Transit visual ───────────────────────────────────────────────────────

/**
 * Where the ship is along its active hyperlane, for the Star Map. Only the two
 * transit phases with a live hop move the ship; every stationary phase is `null`.
 * `progressRatio` is clamped to [0, 1]; a zero-length hop counts as arrived.
 */
export function deriveActiveTransitVisual(
  state: Pick<GameState, 'gamePhase' | 'activeHop' | 'minigames'>
): ActiveTransitVisual | null {
  const hop = state.activeHop;
  const ambushed = state.gamePhase === 'MINIGAME' && traitsOf(state).inTransitFamily;
  if (hop === null || (state.gamePhase !== 'IN_TRANSIT' && !ambushed)) {
    return null;
  }
  const total = hop.totalSeconds ?? hop.remainingSeconds;
  const raw = total > 0 ? 1 - hop.remainingSeconds / total : 1;
  return {
    fromNodeId: hop.fromNodeId,
    toNodeId: hop.toNodeId,
    progressRatio: Math.min(1, Math.max(0, raw)),
  };
}

/** A point on the map canvas, in canvas pixels. */
export interface CanvasPoint {
  x: number;
  y: number;
}

/** Ship pose along its active hyperlane, in canvas pixels. */
export interface TransitPose {
  /** Origin and destination star centres. */
  from: CanvasPoint;
  to: CanvasPoint;
  /** Interpolated ship position (`from` at 0, `to` at 1). */
  position: CanvasPoint;
  /** Direction of travel in degrees (0 = +x / east, clockwise on screen). */
  headingDeg: number;
}

/** Resolve where the ship sits on its lane, or null when either end is off the map. */
export function computeTransitPose(
  nodes: Readonly<Record<string, Pick<StarNode, 'x' | 'y'>>>,
  transit: ActiveTransitVisual
): TransitPose | null {
  const fromNode = lookup(nodes, transit.fromNodeId);
  const toNode = lookup(nodes, transit.toNodeId);
  if (!fromNode || !toNode) return null;
  const from = { x: lyToCanvasPx(fromNode.x), y: lyToCanvasPx(fromNode.y) };
  const to = { x: lyToCanvasPx(toNode.x), y: lyToCanvasPx(toNode.y) };
  const t = Math.min(1, Math.max(0, transit.progressRatio));
  return {
    from,
    to,
    position: { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t },
    headingDeg: Math.atan2(to.y - from.y, to.x - from.x) * (180 / Math.PI),
  };
}

// ── Route progress ───────────────────────────────────────────────────────

/**
 * Flown-leg counter after the leg in flight arrives. The saved course holds only the
 * stops after that leg, so when none remain the counter restarts at zero.
 */
export function legsDoneAfterArrival(
  activeRoute: readonly string[],
  legsDone: number | undefined
): number {
  return activeRoute.length > 0 ? (legsDone ?? 0) + 1 : 0;
}

/** The node the ship is flying to. Written at departure, never changed until arrival. */
export function currentDestinationId(state: {
  activeHop: { readonly toNodeId: string } | null;
}): string | null {
  return state.activeHop?.toNodeId ?? null;
}

/** Where the saved course starts: the current destination while underway, else the current system. */
export function routeAnchorId(state: {
  currentLocationId: string;
  activeHop: { readonly toNodeId: string } | null;
}): string {
  return currentDestinationId(state) ?? state.currentLocationId;
}

// ── Helpers ──────────────────────────────────────────────────────────────

/** Find an edge between two nodes (bidirectional). */
function findEdge(
  edges: readonly RouteEdge[],
  fromId: string,
  toId: string
): RouteEdge | undefined {
  return edges.find(
    (e) =>
      (e.sourceId === fromId && e.targetId === toId) ||
      (e.sourceId === toId && e.targetId === fromId)
  );
}

/**
 * First hop of `[anchor, ...route]` that has no direct charted edge, or null when
 * the whole chain is charted. Used to keep edit-mode selections honest even when
 * the incoming route is already broken (it should never be in production, but the
 * fuzz harness feeds arbitrary routes).
 */
function firstUnchartedHop(
  anchor: string,
  route: readonly string[],
  edges: readonly RouteEdge[]
): { readonly fromId: string; readonly toId: string } | null {
  const chain = [anchor, ...route];
  const brokenIndex = chain.findIndex(
    (id, i) => i > 0 && findEdge(edges, chain[i - 1], id) === undefined
  );
  if (brokenIndex === -1) return null;
  return { fromId: chain[brokenIndex - 1], toId: chain[brokenIndex] };
}

function editModeRouteError(nodes: Record<string, StarNode>, fromId: string, toId: string): string {
  const fromName = lookup(nodes, fromId)?.name ?? fromId;
  const toName = lookup(nodes, toId)?.name ?? toId;
  return `No direct charted hyperlane from ${fromName} to ${toName}. Tap a system connected to ${fromName}.`;
}

/** Trip distance between two nodes in light-years (their map distance converted to travel LY). */
export function computeDistanceLY(a: StarNode, b: StarNode): number {
  return Math.round(travelLyFromMapLy(Math.hypot(a.x - b.x, a.y - b.y)) * 10) / 10;
}

/** Resolve distance for a route leg: use edge distance if charted, else geometric. */
function resolveLegDistance(
  nodes: Record<string, StarNode>,
  edges: readonly RouteEdge[],
  fromId: string,
  toId: string
): number {
  const edge = findEdge(edges, fromId, toId);
  if (edge) return edge.distanceLY;
  const a = lookup(nodes, fromId);
  const b = lookup(nodes, toId);
  return a && b ? computeDistanceLY(a, b) : 0;
}

// ── Canonical route invariant ────────────────────────────────────────────

/**
 * Sanitize a requested route into the canonical anchored form.
 *
 * The canonical route is the *post-origin* stop list `activeRoute`.
 * The input may include the origin at index 0, may have duplicates,
 * or may stop when the origin appears again. We keep only the first
 * contiguous, unique tail starting after the origin.
 */
export function sanitizeAnchoredRoute(
  currentLocationId: string,
  requestedRoute: readonly string[]
): string[] {
  const start = requestedRoute[0] === currentLocationId ? 1 : 0;
  const slice = requestedRoute.slice(start);
  // Find the first index where we should stop (origin or duplicate)
  const stopIndex = slice.findIndex(
    (id, i) => id === currentLocationId || slice.slice(0, i).includes(id)
  );
  const effectiveSlice = stopIndex === -1 ? slice : slice.slice(0, stopIndex);
  // Remove duplicates while preserving order (first occurrence wins)
  return effectiveSlice.filter((id, i) => effectiveSlice.indexOf(id) === i);
}

/**
 * The single anchored chain `[currentLocationId, ...sanitizedActiveRoute]`.
 * Hop `i + 1` always runs `chain[i] -> chain[i + 1]`, so Hop 1 starts at the
 * ship's current location. Every consumer (summary, renderer) derives its legs
 * from this one function.
 */
export function buildAnchoredChain(
  currentLocationId: string,
  activeRoute: readonly string[]
): string[] {
  return [currentLocationId, ...sanitizeAnchoredRoute(currentLocationId, activeRoute)];
}

// ── Shortest path (Dijkstra) ─────────────────────────────────────────────

/**
 * Find the lowest-energy path between two nodes using Dijkstra.
 * Returns node-id chain including both endpoints, or null if disconnected.
 */
export function findShortestPath(
  edges: readonly RouteEdge[],
  fromNodeId: string,
  toNodeId: string
): string[] | null {
  if (fromNodeId === toNodeId) return [fromNodeId];

  // Build adjacency map with energy costs
  const adj = new Map<string, { to: string; cost: number }[]>();
  for (const e of edges) {
    const cost = getEdgeTravelMetrics(e.distanceLY).energyCost;
    const aList = [...(adj.get(e.sourceId) ?? []), { to: e.targetId, cost }];
    // eslint-disable-next-line functional/immutable-data -- adjacency map built incrementally for Dijkstra
    adj.set(e.sourceId, aList);
    const bList = [...(adj.get(e.targetId) ?? []), { to: e.sourceId, cost }];
    // eslint-disable-next-line functional/immutable-data -- adjacency map built incrementally for Dijkstra
    adj.set(e.targetId, bList);
  }

  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const visited = new Set<string>();
  // eslint-disable-next-line functional/immutable-data -- Dijkstra: seed the distance map
  dist.set(fromNodeId, 0);

  // Simple O(V^2) Dijkstra — graph is small (≤ 50 nodes)
  while (true) {
    // eslint-disable-next-line functional/no-let -- Dijkstra: current best node and distance are mutable loop state
    let currentId: string | null = null;
    // eslint-disable-next-line functional/no-let -- Dijkstra: current best node and distance are mutable loop state
    let best = Infinity;
    for (const [id, d] of dist) {
      if (!visited.has(id) && d < best) {
        best = d;
        currentId = id;
      }
    }
    if (currentId === null) break;
    if (currentId === toNodeId) break;
    // eslint-disable-next-line functional/immutable-data -- Dijkstra: mark node as visited
    visited.add(currentId);
    for (const { to, cost } of adj.get(currentId) ?? []) {
      if (visited.has(to)) continue;
      const next = best + cost;
      const known = dist.get(to);
      if (known === undefined || next < known) {
        // eslint-disable-next-line functional/immutable-data -- Dijkstra: relax edge distance
        dist.set(to, next);
        // eslint-disable-next-line functional/immutable-data -- Dijkstra: record predecessor
        prev.set(to, currentId);
      }
    }
  }

  if (!dist.has(toNodeId)) return null;

  // Reconstruct path by collecting nodes in forward order (immutable)
  const buildPath = (cursor: string, acc: string[]): string[] => {
    if (cursor === fromNodeId) return [fromNodeId, ...acc];
    const next = prev.get(cursor);
    if (next === undefined) return [fromNodeId, ...acc];
    return buildPath(next, [cursor, ...acc]);
  };
  return buildPath(toNodeId, []);
}

/**
 * Whole-route validator: `route` must be exactly the canonical post-origin stop
 * list (no origin, no duplicates) and every hop of `[currentLocationId, ...route]`
 * must run along a direct edge of `edges`. An empty route is valid. Reducers use
 * this so no client can persist or engage a broken chain.
 */
export function isValidAnchoredRoute(
  currentLocationId: string,
  route: readonly string[],
  edges: readonly RouteEdge[]
): boolean {
  if (sanitizeAnchoredRoute(currentLocationId, route).length !== route.length) return false;
  const chain = [currentLocationId, ...route];
  return chain.every((id, i) => i === 0 || findEdge(edges, chain[i - 1], id) !== undefined);
}

// ── Edit-mode selection logic ────────────────────────────────────────────

export interface EditModeSelectionInput {
  currentLocationId: string;
  activeRoute: readonly string[];
  tappedNodeId: string;
  nodes: Record<string, StarNode>;
  edges: readonly RouteEdge[];
}

/**
 * Apply a node tap in edit-route mode over the anchored chain
 * `[currentLocationId, ...activeRoute]`.
 *
 * Rules:
 * - Tapping the current location clears the route.
 * - Tapping the tail node pops it.
 * - Tapping an earlier stop truncates every downstream hop.
 * - Tapping any other node appends it ONLY when a direct charted edge joins it
 *   to the current tail, so each new hop starts where the previous one ended.
 *   Otherwise the route is left unchanged (never auto-bridged) and a
 *   non-blocking error hint is returned.
 */
export function selectNodeInEditMode(input: EditModeSelectionInput): EditModeSelectionResult {
  const { currentLocationId, tappedNodeId, nodes, edges } = input;
  const activeRoute = sanitizeAnchoredRoute(currentLocationId, input.activeRoute);

  if (tappedNodeId === currentLocationId) {
    return { activeRoute: [], error: null };
  }

  const existingIndex = activeRoute.indexOf(tappedNodeId);
  if (existingIndex !== -1) {
    // Tail tap pops it; an earlier tap keeps everything up to and including it.
    const keepCount = existingIndex === activeRoute.length - 1 ? existingIndex : existingIndex + 1;
    const truncated = activeRoute.slice(0, keepCount);
    const broken = firstUnchartedHop(currentLocationId, truncated, edges);
    if (broken !== null) {
      // The kept prefix is not anchored to the current location: leave the route
      // untouched and report the broken hop instead of accepting a broken chain.
      return { activeRoute, error: editModeRouteError(nodes, broken.fromId, broken.toId) };
    }
    return { activeRoute: truncated, error: null };
  }

  const tailId = activeRoute.length > 0 ? activeRoute[activeRoute.length - 1] : currentLocationId;
  if (!findEdge(edges, tailId, tappedNodeId)) {
    const tailName = lookup(nodes, tailId)?.name ?? tailId;
    const name = lookup(nodes, tappedNodeId)?.name ?? tappedNodeId;
    return {
      activeRoute,
      error: `No direct charted hyperlane from ${tailName} to ${name}. Tap a system connected to ${tailName}.`,
    };
  }
  const extended = [...activeRoute, tappedNodeId];
  const broken = firstUnchartedHop(currentLocationId, extended, edges);
  if (broken !== null) {
    // The tail connects, but an earlier hop of the incoming route is already
    // uncharted: leave the route untouched rather than extending a broken chain.
    return { activeRoute, error: editModeRouteError(nodes, broken.fromId, broken.toId) };
  }
  return { activeRoute: extended, error: null };
}

// ── Route summary ────────────────────────────────────────────────────────

/**
 * Compute full route summary for the anchored route chain.
 */
export function computeRouteSummary(
  nodes: Record<string, StarNode>,
  edges: readonly RouteEdge[],
  currentLocationId: string,
  activeRoute: readonly string[],
  currentEnergy: number
): RouteSummary {
  const chain = buildAnchoredChain(currentLocationId, activeRoute);
  const legs: RouteLeg[] = chain
    .slice(0, -1)
    .map((fromId, i) => {
      const toId = chain[i + 1];
      const toNode = lookup(nodes, toId);
      if (!toNode) return null;
      const distanceLY = resolveLegDistance(nodes, edges, fromId, toId);
      const { energyCost, durationSeconds } = getEdgeTravelMetrics(distanceLY);
      return {
        legIndex: i,
        fromNodeId: fromId,
        toNodeId: toId,
        toNodeName: toNode.name,
        distanceLY,
        energyCost,
        durationSeconds,
      };
    })
    .filter((leg): leg is RouteLeg => leg !== null);

  const totalEnergyCost = legs.reduce((sum, l) => sum + l.energyCost, 0);
  const totalDistanceLY = legs.reduce((sum, l) => sum + l.distanceLY, 0);
  const totalDurationSeconds = legs.reduce((sum, l) => sum + l.durationSeconds, 0);
  const canAfford = totalEnergyCost <= currentEnergy;
  const energyShortfall = canAfford ? 0 : totalEnergyCost - currentEnergy;

  return {
    legs,
    totalDistanceLY,
    totalEnergyCost,
    totalDurationSeconds,
    canAfford,
    energyShortfall,
  };
}

/**
 * Remove the stop at itinerary `stopIndex` and every stop after it.
 *
 * `fullRoute` is the canonical chain `[origin, ...stops]`. Itinerary leg
 * `stopIndex` connects `fullRoute[stopIndex]` → `fullRoute[stopIndex + 1]`,
 * so removing that leg drops `fullRoute[stopIndex + 1]` and everything
 * downstream, keeping `fullRoute.slice(0, stopIndex + 1)`.
 *
 * Never removes the origin (always keeps at least the first element).
 */
export function removeRouteStopAtIndex(fullRoute: readonly string[], stopIndex: number): string[] {
  const keepCount = Math.max(1, stopIndex + 1);
  return fullRoute.slice(0, keepCount);
}
