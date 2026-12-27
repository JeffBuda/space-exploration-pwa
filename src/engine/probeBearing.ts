/**
 * Pure Phase 1 Recon Probe specifications and directional bearing resolver.
 *
 * Zero React / DOM / Date / Math.random / `src/pybot/` imports; copy-on-write
 * immutable (zero `let`, zero mutation, zero classes, zero `this`).
 */
import type { GameState } from './gameStateMachine.types';
import type { RouteEdge, StarNode } from './mapTypes';
import type {
  ActiveProbe,
  ProbeBearingResolution,
  ProbeDirection,
  ProbeSpec,
  ProbeTierId,
} from './probe.types';

export const PROBE_SPECS: Readonly<Record<ProbeTierId, ProbeSpec>> = {
  recon_mk1: {
    name: 'Recon Probe Mk I',
    costCredits: 45,
    maxRangeLY: 40,
    secondsPerLY: 20,
    scansSystems: true,
    scansBodies: true,
    catalogsElements: true,
  },
  recon_mk2: {
    name: 'Recon Probe Mk II',
    costCredits: 110,
    maxRangeLY: 65,
    secondsPerLY: 20,
    scansSystems: true,
    scansBodies: true,
    catalogsElements: true,
  },
  recon_mk3: {
    name: 'Recon Probe Mk III',
    costCredits: 220,
    maxRangeLY: 100,
    secondsPerLY: 20,
    scansSystems: true,
    scansBodies: true,
    catalogsElements: true,
  },
};

export const PROBE_TIER_IDS: readonly ProbeTierId[] = ['recon_mk1', 'recon_mk2', 'recon_mk3'];

export const PROBE_DIRECTIONS: readonly ProbeDirection[] = [
  'N',
  'NE',
  'E',
  'SE',
  'S',
  'SW',
  'W',
  'NW',
];

export const DEFAULT_PROBE_INVENTORY: Readonly<Record<ProbeTierId, number>> = {
  recon_mk1: 0,
  recon_mk2: 0,
  recon_mk3: 0,
};

/** A new run's probe slice: none owned, none flying, none lost. */
export const INITIAL_PROBE_STATE = {
  probes: DEFAULT_PROBE_INVENTORY,
  activeProbes: [],
  nextNpcSeqId: 1,
  latestRetiredProbeNotice: null,
  lostProbes: [],
} as const satisfies Pick<
  GameState,
  'probes' | 'activeProbes' | 'nextNpcSeqId' | 'latestRetiredProbeNotice' | 'lostProbes'
>;

const DIAGONAL = Math.SQRT1_2;

const HEADINGS: Readonly<Record<ProbeDirection, { readonly x: number; readonly y: number }>> = {
  N: { x: 0, y: -1 },
  NE: { x: DIAGONAL, y: -DIAGONAL },
  E: { x: 1, y: 0 },
  SE: { x: DIAGONAL, y: DIAGONAL },
  S: { x: 0, y: 1 },
  SW: { x: -DIAGONAL, y: DIAGONAL },
  W: { x: -1, y: 0 },
  NW: { x: -DIAGONAL, y: -DIAGONAL },
};

/** Half-width of one 8-way compass cone (22.5 degrees). */
const COMPASS_CONE_COS = Math.cos(Math.PI / 8);
const DOT_EPSILON = 1e-9;

export type ProbeWorld = Pick<GameState, 'originalSeed' | 'universeNodes' | 'universeEdges'>;

export function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function sortedBy<T>(items: readonly T[], compare: (a: T, b: T) => number): readonly T[] {
  return items.reduce<readonly T[]>((out, item) => {
    const at = out.findIndex((existing) => compare(item, existing) < 0);
    const index = at === -1 ? out.length : at;
    return [...out.slice(0, index), item, ...out.slice(index)];
  }, []);
}

export function nodeAt(
  nodes: Readonly<Record<string, StarNode>>,
  nodeId: string
): StarNode | undefined {
  return Object.prototype.hasOwnProperty.call(nodes, nodeId) ? nodes[nodeId] : undefined;
}

interface EdgeCandidate {
  readonly edge: RouteEdge;
  readonly toNodeId: string;
  readonly dx: number;
  readonly dy: number;
  readonly dot: number;
}

function otherEnd(edge: RouteEdge, nodeId: string): string | null {
  if (edge.sourceId === nodeId) return edge.targetId;
  return edge.targetId === nodeId ? edge.sourceId : null;
}

export function nearestCompassDirection(dx: number, dy: number): ProbeDirection {
  const length = Math.hypot(dx, dy);
  if (length === 0) return 'N';
  return PROBE_DIRECTIONS.reduce<{ readonly dir: ProbeDirection; readonly dot: number }>(
    (best, dir) => {
      const h = HEADINGS[dir];
      const dot = (dx * h.x + dy * h.y) / length;
      return dot > best.dot + DOT_EPSILON ? { dir, dot } : best;
    },
    { dir: 'N', dot: -Infinity }
  ).dir;
}

function unvisitedCandidates(
  world: ProbeWorld,
  probe: Pick<ActiveProbe, 'direction' | 'visitedNodeIds'>,
  fromNodeId: string
): readonly EdgeCandidate[] {
  const from = nodeAt(world.universeNodes, fromNodeId);
  if (!from) return [];
  const heading = HEADINGS[probe.direction];
  const visited = new Set(probe.visitedNodeIds);
  return world.universeEdges.flatMap((edge): EdgeCandidate[] => {
    const toNodeId = otherEnd(edge, fromNodeId);
    const to =
      toNodeId === null || visited.has(toNodeId)
        ? undefined
        : nodeAt(world.universeNodes, toNodeId);
    if (toNodeId === null || !to) return [];
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length === 0) return [];
    const dot = (dx * heading.x + dy * heading.y) / length;
    return [{ edge, toNodeId, dx, dy, dot }];
  });
}

function compareEdgeCandidates(a: EdgeCandidate, b: EdgeCandidate): number {
  if (a.toNodeId !== b.toNodeId) return a.toNodeId < b.toNodeId ? -1 : 1;
  return a.edge.id < b.edge.id ? -1 : a.edge.id > b.edge.id ? 1 : 0;
}

/**
 * Resolve the next unvisited outgoing lane for a probe at `currentNodeId`:
 *  1. Checks unvisited edges within the requested ±22.5° compass cone.
 *  2. If none sit in the cone, falls back to the closest unvisited edge across
 *     all directions by angular delta (max dot product), setting `fallbackTriggered: true`.
 *  3. Breaks exact angular ties lexicographically by `toNodeId`, then `edge.id`.
 *  4. Returns `null` only when every outgoing lane leads to a visited node (`dead_end`).
 */
export function resolveProbeBearing(
  world: ProbeWorld,
  probe: Pick<ActiveProbe, 'direction' | 'visitedNodeIds'>,
  currentNodeId: string
): ProbeBearingResolution | null {
  const candidates = unvisitedCandidates(world, probe, currentNodeId);
  if (candidates.length === 0) return null;
  const inCone = candidates.filter((c) => c.dot >= COMPASS_CONE_COS - DOT_EPSILON);
  const fallbackTriggered = inCone.length === 0;
  const pool = fallbackTriggered ? candidates : inCone;
  const bestDot = pool.reduce((max, c) => Math.max(max, c.dot), -Infinity);
  const tied = sortedBy(
    pool.filter((c) => c.dot >= bestDot - DOT_EPSILON),
    compareEdgeCandidates
  );
  const chosen = tied[0];
  const resolvedBearing = fallbackTriggered
    ? nearestCompassDirection(chosen.dx, chosen.dy)
    : probe.direction;
  return {
    requestedBearing: probe.direction,
    resolvedBearing,
    fallbackTriggered,
    edge: chosen.edge,
    toNodeId: chosen.toNodeId,
  };
}

/** Convenience wrapper returning only the chosen edge and target node. */
export function pickNextProbeEdge(
  world: ProbeWorld,
  probe: Pick<ActiveProbe, 'direction' | 'visitedNodeIds'>,
  currentNodeId: string
): { readonly edge: RouteEdge; readonly toNodeId: string } | null {
  const resolved = resolveProbeBearing(world, probe, currentNodeId);
  return resolved ? { edge: resolved.edge, toNodeId: resolved.toNodeId } : null;
}
