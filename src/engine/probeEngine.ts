/**
 * Pure unmanned-probe simulation: purchase, launch, directional hyperlane
 * traversal, discovery and retirement.
 *
 * A probe flies one hyperlane leg at a time through the pre-generated universe,
 * always preferring the unvisited lane closest to its compass heading and never
 * turning back. It retires ("loses contact") when no forward lane is left or the
 * next lane is longer than its remaining range. Time is driven only by
 * `advanceProbesBySeconds`, which resolves any number of legs inside one large
 * `deltaSeconds`, so the live tick and offline catch-up behave identically.
 *
 * Zero React / DOM / Date / Math.random; every function is copy-on-write.
 */
import type { GameState } from './gameStateMachine.types';
import type { RouteEdge, StarNode } from './mapTypes';
import type {
  ActiveProbe,
  ProbeDirection,
  ProbeRetireReason,
  ProbeSpec,
  ProbeTierId,
  RetiredProbeNotice,
} from './probe.types';
import { createScopedRng } from './codexNaming';
import { revealAdjacentOnSystemScan, revealArrivedSystemOnly } from './starMapDiscovery';

// ── Tuning ───────────────────────────────────────────────────────────────────

export const PROBE_SPECS: Readonly<Record<ProbeTierId, ProbeSpec>> = {
  recon: {
    name: 'Recon Probe',
    costCredits: 45,
    maxRangeLY: 10,
    secondsPerLY: 20,
    scansSystems: false,
  },
  survey: {
    name: 'Survey Probe',
    costCredits: 120,
    maxRangeLY: 15,
    secondsPerLY: 30,
    scansSystems: true,
  },
};

export const PROBE_TIER_IDS: readonly ProbeTierId[] = ['recon', 'survey'];

/** Clockwise from north — the order the compass picker lays them out. */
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
  recon: 0,
  survey: 0,
};

const DIAGONAL = Math.SQRT1_2;

/** Unit heading per direction in map space (y grows downward, so N = -y). */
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

/** Tolerance for "on the boundary of the forward hemisphere" and for dot-product ties. */
const DOT_EPSILON = 1e-9;

const SPACEPORT_PHASES: ReadonlySet<GameState['gamePhase']> = new Set([
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
]);

/** The slice of `GameState` a probe needs to read the hidden universe. */
export type ProbeWorld = Pick<GameState, 'originalSeed' | 'universeNodes' | 'universeEdges'>;

/** Everything about a probe except the leg it is flying. */
type ProbeBase = Omit<
  ActiveProbe,
  'legToNodeId' | 'legEdgeId' | 'legDistanceLY' | 'legRemainingSeconds'
>;

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Stable ascending copy of `items` (insertion order, no in-place sort). */
function sortedBy<T>(items: readonly T[], compare: (a: T, b: T) => number): readonly T[] {
  return items.reduce<readonly T[]>((out, item) => {
    const at = out.findIndex((existing) => compare(item, existing) < 0);
    const index = at === -1 ? out.length : at;
    return [...out.slice(0, index), item, ...out.slice(index)];
  }, []);
}

function nodeAt(nodes: Readonly<Record<string, StarNode>>, nodeId: string): StarNode | undefined {
  return Object.prototype.hasOwnProperty.call(nodes, nodeId) ? nodes[nodeId] : undefined;
}

// ── Directional edge selection ───────────────────────────────────────────────

interface EdgeCandidate {
  readonly edge: RouteEdge;
  readonly toNodeId: string;
  /** Cosine of the angle between the lane and the probe's heading. */
  readonly dot: number;
}

function otherEnd(edge: RouteEdge, nodeId: string): string | null {
  if (edge.sourceId === nodeId) return edge.targetId;
  return edge.targetId === nodeId ? edge.sourceId : null;
}

function forwardCandidates(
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
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length === 0) return [];
    const dot = ((to.x - from.x) * heading.x + (to.y - from.y) * heading.y) / length;
    return dot >= -DOT_EPSILON ? [{ edge, toNodeId, dot }] : [];
  });
}

/**
 * Pick the next hyperlane for a probe standing at `currentNodeId`: the unvisited
 * lane inside the forward hemisphere (`dot >= 0`) that best matches the heading.
 * Exact ties are broken by a seeded RNG over the id-sorted tied lanes, so the
 * result depends only on the seed, the probe id and the map. `null` = dead end.
 */
export function pickNextProbeEdge(
  world: ProbeWorld,
  probe: Pick<ActiveProbe, 'id' | 'direction' | 'visitedNodeIds'>,
  currentNodeId: string
): { readonly edge: RouteEdge; readonly toNodeId: string } | null {
  const candidates = forwardCandidates(world, probe, currentNodeId);
  if (candidates.length === 0) return null;
  const best = candidates.reduce((max, c) => Math.max(max, c.dot), -Infinity);
  const tied = sortedBy(
    candidates.filter((c) => c.dot >= best - DOT_EPSILON),
    (a, b) => (a.toNodeId < b.toNodeId ? -1 : a.toNodeId > b.toNodeId ? 1 : 0)
  );
  const rng = createScopedRng(`${world.originalSeed}::probe-tie:${probe.id}:${currentNodeId}`);
  const chosen = tied[Math.floor(rng() * tied.length)] ?? tied[0];
  return { edge: chosen.edge, toNodeId: chosen.toNodeId };
}

// ── Legs ─────────────────────────────────────────────────────────────────────

type LegStart =
  | { readonly kind: 'leg'; readonly probe: ActiveProbe }
  | { readonly kind: 'retire'; readonly reason: ProbeRetireReason };

function legSeconds(tierId: ProbeTierId, distanceLY: number): number {
  return Math.max(1, Math.round(distanceLY * PROBE_SPECS[tierId].secondsPerLY));
}

/**
 * Pre-flight at node A: choose the next lane and check the range BEFORE
 * committing to it. A lane longer than the remaining range retires the probe at
 * A without revealing B.
 */
function startLeg(world: ProbeWorld, base: ProbeBase): LegStart {
  const next = pickNextProbeEdge(world, base, base.currentNodeId);
  if (!next) return { kind: 'retire', reason: 'dead_end' };
  if (base.remainingRangeLY < next.edge.distanceLY) {
    return { kind: 'retire', reason: 'out_of_range' };
  }
  return {
    kind: 'leg',
    probe: {
      ...base,
      legToNodeId: next.toNodeId,
      legEdgeId: next.edge.id,
      legDistanceLY: next.edge.distanceLY,
      legRemainingSeconds: legSeconds(base.tierId, next.edge.distanceLY),
    },
  };
}

/** The probe after finishing its in-flight leg: range spent, destination visited. */
function completeLeg(probe: ActiveProbe): ProbeBase {
  return {
    ...probe,
    currentNodeId: probe.legToNodeId,
    remainingRangeLY: roundOneDecimal(probe.remainingRangeLY - probe.legDistanceLY),
    visitedNodeIds: [...probe.visitedNodeIds, probe.legToNodeId],
    discoveredCount: probe.discoveredCount + 1,
  };
}

function buildRetiredNotice(
  world: ProbeWorld,
  probe: ProbeBase,
  reason: ProbeRetireReason
): RetiredProbeNotice {
  return {
    id: `retired-${probe.id}`,
    tierId: probe.tierId,
    direction: probe.direction,
    systemsRevealedCount: probe.discoveredCount,
    lastSystemId: probe.currentNodeId,
    lastSystemName: nodeAt(world.universeNodes, probe.currentNodeId)?.name ?? probe.currentNodeId,
    reason,
  };
}

// ── Purchase & launch ────────────────────────────────────────────────────────

/** Buy one probe at a Spaceport; no-op when not docked or Credits fall short. */
export function buyProbe(state: GameState, tierId: ProbeTierId): GameState {
  if (!SPACEPORT_PHASES.has(state.gamePhase)) return state;
  const cost = PROBE_SPECS[tierId].costCredits;
  if (state.credits < cost) return state;
  return {
    ...state,
    credits: Math.max(0, Math.floor(state.credits - cost)),
    probes: { ...state.probes, [tierId]: state.probes[tierId] + 1 },
  };
}

export type ProbeLaunchBlocker = 'no_probe' | 'wrong_phase' | 'no_lane' | 'out_of_range';

function seedProbe(state: GameState, tierId: ProbeTierId, direction: ProbeDirection): ProbeBase {
  const origin = state.currentLocationId;
  return {
    id: `probe-${tierId}-${direction}-${origin}-${Math.floor(state.elapsedSeconds)}-${state.activeProbes.length}`,
    tierId,
    direction,
    originNodeId: origin,
    currentNodeId: origin,
    remainingRangeLY: PROBE_SPECS[tierId].maxRangeLY,
    visitedNodeIds: [origin],
    discoveredCount: 0,
  };
}

/** Why a probe cannot be launched right now, or null when it can. */
export function getProbeLaunchBlocker(
  state: GameState,
  tierId: ProbeTierId,
  direction: ProbeDirection
): ProbeLaunchBlocker | null {
  if (state.probes[tierId] <= 0) return 'no_probe';
  if (state.activeHop !== null || state.gamePhase === 'INSTALL_GATE') return 'wrong_phase';
  const leg = startLeg(state, seedProbe(state, tierId, direction));
  if (leg.kind === 'leg') return null;
  return leg.reason === 'dead_end' ? 'no_lane' : 'out_of_range';
}

/**
 * Launch one probe of `tierId` from the current system along `direction`.
 * Blocked launches (no probe, mid-hop, no lane that way) return `state`
 * untouched so the probe is never consumed for nothing.
 */
export function launchProbe(
  state: GameState,
  tierId: ProbeTierId,
  direction: ProbeDirection
): GameState {
  if (getProbeLaunchBlocker(state, tierId, direction) !== null) return state;
  const leg = startLeg(state, seedProbe(state, tierId, direction));
  if (leg.kind !== 'leg') return state;
  return {
    ...state,
    probes: { ...state.probes, [tierId]: state.probes[tierId] - 1 },
    activeProbes: [...state.activeProbes, leg.probe],
  };
}

/** Clear the retired-probe banner. */
export function dismissProbeNotice(state: GameState): GameState {
  return state.latestRetiredProbeNotice === null
    ? state
    : { ...state, latestRetiredProbeNotice: null };
}

// ── Time ─────────────────────────────────────────────────────────────────────

interface ProbeArrival {
  readonly atSeconds: number;
  readonly probeIndex: number;
  readonly tierId: ProbeTierId;
  readonly nodeId: string;
  readonly edgeId: string;
}

interface ProbeRetirement {
  readonly atSeconds: number;
  readonly probeIndex: number;
  readonly notice: RetiredProbeNotice;
}

interface ProbeRun {
  /** The probe after this much time, or null when it retired. */
  readonly probe: ActiveProbe | null;
  readonly arrivals: readonly ProbeArrival[];
  readonly retirement: ProbeRetirement | null;
}

/** Fly one probe for `budget` seconds, completing as many legs as the time allows. */
function runProbe(
  world: ProbeWorld,
  probe: ActiveProbe,
  probeIndex: number,
  budget: number,
  clock: number,
  arrivals: readonly ProbeArrival[]
): ProbeRun {
  if (probe.legRemainingSeconds > budget) {
    const flying = { ...probe, legRemainingSeconds: probe.legRemainingSeconds - budget };
    return { probe: flying, arrivals, retirement: null };
  }
  const atSeconds = clock + probe.legRemainingSeconds;
  const reached = completeLeg(probe);
  const arrived: readonly ProbeArrival[] = [
    ...arrivals,
    {
      atSeconds,
      probeIndex,
      tierId: probe.tierId,
      nodeId: probe.legToNodeId,
      edgeId: probe.legEdgeId,
    },
  ];
  const leg = startLeg(world, reached);
  if (leg.kind === 'retire') {
    const notice = buildRetiredNotice(world, reached, leg.reason);
    return { probe: null, arrivals: arrived, retirement: { atSeconds, probeIndex, notice } };
  }
  return runProbe(
    world,
    leg.probe,
    probeIndex,
    budget - probe.legRemainingSeconds,
    atSeconds,
    arrived
  );
}

interface DiscoverySlice {
  readonly revealedNodeIds: readonly string[];
  readonly scannedSystemIds: readonly string[];
  readonly universeNodes: Readonly<Record<string, StarNode>>;
  readonly probeChartedEdgeIds: readonly string[];
}

/** Reveal what a probe learned at one reached system (Survey also scans it). */
function applyArrival(
  world: ProbeWorld,
  slice: DiscoverySlice,
  arrival: ProbeArrival
): DiscoverySlice {
  const probeChartedEdgeIds = slice.probeChartedEdgeIds.includes(arrival.edgeId)
    ? slice.probeChartedEdgeIds
    : [...slice.probeChartedEdgeIds, arrival.edgeId];
  if (!PROBE_SPECS[arrival.tierId].scansSystems) {
    return {
      ...slice,
      revealedNodeIds: revealArrivedSystemOnly(slice.revealedNodeIds, arrival.nodeId),
      probeChartedEdgeIds,
    };
  }
  const scan = revealAdjacentOnSystemScan(
    slice.universeNodes,
    slice.revealedNodeIds,
    slice.scannedSystemIds,
    arrival.nodeId,
    world.universeEdges
  );
  return {
    revealedNodeIds: scan.revealedNodeIds,
    scannedSystemIds: scan.scannedSystemIds,
    universeNodes: scan.universeNodes,
    probeChartedEdgeIds,
  };
}

function byTimeThenProbe(
  a: { readonly atSeconds: number; readonly probeIndex: number },
  b: { readonly atSeconds: number; readonly probeIndex: number }
): number {
  return a.atSeconds - b.atSeconds || a.probeIndex - b.probeIndex;
}

/**
 * Advance every active probe by `deltaSeconds` of game time.
 *
 * Each probe's legs are resolved back to back (a long offline gap can finish
 * several), then all arrivals are applied in chronological order so discovery
 * order and the "latest retirement" are independent of probe list order.
 */
export function advanceProbesBySeconds(state: GameState, deltaSeconds: number): GameState {
  if (state.activeProbes.length === 0) return state;
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return state;

  const runs = state.activeProbes.map((probe, index) =>
    runProbe(state, probe, index, deltaSeconds, 0, [])
  );
  const initial: DiscoverySlice = {
    revealedNodeIds: state.revealedNodeIds,
    scannedSystemIds: state.scannedSystemIds,
    universeNodes: state.universeNodes,
    probeChartedEdgeIds: state.probeChartedEdgeIds,
  };
  const discovery = sortedBy(
    runs.flatMap((run) => run.arrivals),
    byTimeThenProbe
  ).reduce((slice, arrival) => applyArrival(state, slice, arrival), initial);
  const retirements = sortedBy(
    runs.flatMap((run) => (run.retirement ? [run.retirement] : [])),
    byTimeThenProbe
  );
  const latest = retirements[retirements.length - 1];

  return {
    ...state,
    ...discovery,
    activeProbes: runs.flatMap((run) => (run.probe ? [run.probe] : [])),
    latestRetiredProbeNotice: latest ? latest.notice : state.latestRetiredProbeNotice,
  };
}
