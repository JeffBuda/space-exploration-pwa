/**
 * Deterministic Starport contract engine: the per-port contract catalog, its
 * two-axis pricing (hop count x wall-clock deadline) and the canonical
 * fog-of-war selector the UI consumes.
 *
 * Pure TypeScript — no React, DOM, Date or Math.random. Every roll comes from a
 * scoped seeded RNG (`originalSeed + ':contract-catalog:' + systemId`), so a port
 * always offers the same contracts for a given run seed.
 */
import { lookup } from '@/lib/records';
import type {
  ActiveContract,
  ContractDeadlineBucket,
  ContractDistanceTier,
  ContractListing,
  GameState,
} from './gameStateMachine.types';
import type { RouteEdge, StarNode } from './mapTypes';
import { createScopedRng, pickOne, type SeededRng } from './codexNaming';
import { PASSENGER_FIRST_NAMES, PASSENGER_LAST_NAMES } from './contractNames';
import { findShortestPath } from './routeEngine';
import { getEdgeTravelMetrics, getKnownUniverseSubgraph } from './starMapDiscovery';
import { ELEMENTS, type ElementRarity, type PeriodicElement } from '@/lib/elements';

/** Slice of a universe / game state the catalog generator reads. */
export interface ContractUniverse {
  readonly originalSeed: string;
  readonly universeNodes: Readonly<Record<string, StarNode>>;
  readonly universeEdges: readonly RouteEdge[];
}

/** Slice of game state the fog-of-war listing filter reads: charted map plus held contracts. */
export interface AvailableContractsState extends ContractUniverse {
  readonly revealedNodeIds: readonly string[];
  readonly scannedSystemIds: readonly string[];
  readonly probeChartedEdgeIds: readonly string[];
  readonly activeContracts: readonly ActiveContract[];
}

// ── Tuning tables ────────────────────────────────────────────────────────────

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;

/** One offered wall-clock window and how hard it leans on the payout. */
interface DeadlineProfile {
  /** Wall-clock seconds after acceptance; `null` = no deadline. */
  readonly seconds: number | null;
  readonly bucket: ContractDeadlineBucket;
  /** Time-urgency multiplier on the hop-based bid (tighter window = higher). */
  readonly urgency: number;
  /** Upfront collateral as a share of the bid (tighter window = steeper). */
  readonly depositRate: number;
}

/**
 * The full deadline spread every Starport draws from, tightest first. Sprint and
 * session windows pay an urgency premium and demand a steeper deposit; multi-day
 * and untimed hauls pay little urgency, but their hop count still carries value.
 */
const DEADLINE_PROFILES: readonly DeadlineProfile[] = [
  { seconds: 5 * MINUTE, bucket: 'sprint', urgency: 1.8, depositRate: 0.4 },
  { seconds: 15 * MINUTE, bucket: 'sprint', urgency: 1.7, depositRate: 0.38 },
  { seconds: 20 * MINUTE, bucket: 'sprint', urgency: 1.6, depositRate: 0.36 },
  { seconds: 30 * MINUTE, bucket: 'sprint', urgency: 1.5, depositRate: 0.34 },
  { seconds: 45 * MINUTE, bucket: 'sprint', urgency: 1.4, depositRate: 0.32 },
  { seconds: 2 * HOUR, bucket: 'session', urgency: 1.3, depositRate: 0.28 },
  { seconds: 4 * HOUR, bucket: 'session', urgency: 1.25, depositRate: 0.26 },
  { seconds: 6 * HOUR, bucket: 'session', urgency: 1.2, depositRate: 0.24 },
  { seconds: 8 * HOUR, bucket: 'session', urgency: 1.15, depositRate: 0.22 },
  { seconds: 10 * HOUR, bucket: 'session', urgency: 1.12, depositRate: 0.2 },
  { seconds: 12 * HOUR, bucket: 'session', urgency: 1.1, depositRate: 0.18 },
  { seconds: DAY, bucket: 'multi_day', urgency: 1.08, depositRate: 0.16 },
  { seconds: 3 * DAY, bucket: 'multi_day', urgency: 1.05, depositRate: 0.14 },
  { seconds: 5 * DAY, bucket: 'multi_day', urgency: 1.02, depositRate: 0.12 },
  { seconds: 7 * DAY, bucket: 'multi_day', urgency: 1, depositRate: 0.11 },
  { seconds: null, bucket: 'untimed', urgency: 1, depositRate: 0.1 },
];

/** Loose windows used to fill the slots left after every deadline has been offered once. */
const FILLER_DEADLINE_SECONDS: readonly (number | null)[] = [
  null,
  6 * HOUR,
  12 * HOUR,
  DAY,
  3 * DAY,
  7 * DAY,
];

/** A window must exceed the baseline travel time by this factor to be offered. */
const MIN_DEADLINE_SLACK = 1.1;

/** Contracts generated per port, by distance tier (20 total). */
const TIER_COUNTS: Readonly<Record<ContractDistanceTier, number>> = {
  local: 7,
  mid_range: 7,
  epic: 6,
};

/** Local tier guarantees this many contracts to 1-hop direct neighbors. */
const GUARANTEED_NEIGHBOR_CONTRACTS = 3;

/** Hop-axis pricing: `bid = BASE_BID_PER_HOP * hops ^ HOP_EXPONENT` (before urgency). */
const BASE_BID_PER_HOP = 150;
const HOP_EXPONENT = 1.35;
/** Each contract's bid is jittered by +-this share around the formula. */
const BID_JITTER = 0.1;

/** Highest element rarity a contract tier may request. */
const TIER_RARITIES: Readonly<Record<ContractDistanceTier, readonly ElementRarity[]>> = {
  local: ['common', 'uncommon'],
  mid_range: ['common', 'uncommon', 'rare'],
  epic: ['uncommon', 'rare', 'epic'],
};

const MAX_ELEMENT_QUANTITY = 25;

// ── Graph helpers ────────────────────────────────────────────────────────────

function buildAdjacency(edges: readonly RouteEdge[]): ReadonlyMap<string, readonly string[]> {
  const nodes = new Set(edges.flatMap((edge) => [edge.sourceId, edge.targetId]));
  return new Map(
    [...nodes].map((node) => [
      node,
      edges
        .filter((edge) => edge.sourceId === node || edge.targetId === node)
        .map((edge) => (edge.sourceId === node ? edge.targetId : edge.sourceId)),
    ])
  );
}

/** Breadth-first hop counts from `originId` across the full sector graph. */
function computeHopCounts(
  originId: string,
  adjacency: ReadonlyMap<string, readonly string[]>
): ReadonlyMap<string, number> {
  const hops = new Map<string, number>([[originId, 0]]);
  const walk = (frontier: readonly string[]): void => {
    if (frontier.length === 0) return;
    const next = frontier.flatMap((id) =>
      (adjacency.get(id) ?? [])
        .filter((neighbor) => !hops.has(neighbor))
        .map((neighbor) => {
          // BFS: mark neighbor as visited; the map is returned read-only to callers.
          // eslint-disable-next-line functional/immutable-data
          hops.set(neighbor, (hops.get(id) ?? 0) + 1);
          return neighbor;
        })
    );
    walk(next);
  };
  walk([originId]);
  return hops;
}

/** Baseline travel seconds along the cheapest (lowest-energy) route. */
function baselineTravelSeconds(
  edges: readonly RouteEdge[],
  originId: string,
  destinationId: string
): number {
  const path = findShortestPath(edges, originId, destinationId);
  if (!path) return 0;
  return path.slice(1).reduce((total, nodeId, index) => {
    const from = path[index];
    const edge = edges.find(
      (e) =>
        (e.sourceId === from && e.targetId === nodeId) ||
        (e.targetId === from && e.sourceId === nodeId)
    );
    return total + (edge ? getEdgeTravelMetrics(edge.distanceLY).durationSeconds : 0);
  }, 0);
}

export function distanceTierForHops(hops: number): ContractDistanceTier {
  if (hops <= 2) return 'local';
  return hops <= 4 ? 'mid_range' : 'epic';
}

/** Hop-axis base value (CR) for a route of `hopCount` legs, before urgency and jitter. */
function baseBidForHops(hopCount: number): number {
  return Math.round(BASE_BID_PER_HOP * Math.pow(Math.max(1, hopCount), HOP_EXPONENT));
}

/** Bucket for any wall-clock window (migrates saves from before deadline buckets existed). */
export function deadlineBucketForSeconds(timeLimitSeconds: number | null): ContractDeadlineBucket {
  if (timeLimitSeconds === null || timeLimitSeconds <= 0) return 'untimed';
  if (timeLimitSeconds <= 45 * MINUTE) return 'sprint';
  return timeLimitSeconds <= 12 * HOUR ? 'session' : 'multi_day';
}

/** Looks up the profile for a wall-clock window (`null` = untimed). */
function deadlineProfileFor(timeLimitSeconds: number | null): DeadlineProfile {
  return (
    DEADLINE_PROFILES.find((profile) => profile.seconds === timeLimitSeconds) ??
    DEADLINE_PROFILES[DEADLINE_PROFILES.length - 1]
  );
}

/** Bid and deposit for one route + window. Whole credits; the deposit is always >= 1. */
function priceContract(
  rng: SeededRng,
  hopCount: number,
  profile: DeadlineProfile
): { readonly bidCredits: number; readonly depositCredits: number } {
  const jitter = 1 - BID_JITTER + rng() * BID_JITTER * 2;
  const bidCredits = Math.max(1, Math.round(baseBidForHops(hopCount) * profile.urgency * jitter));
  return {
    bidCredits,
    depositCredits: Math.max(1, Math.round(bidCredits * profile.depositRate)),
  };
}

function rollElement(rng: SeededRng, tier: ContractDistanceTier): PeriodicElement {
  const rarities = TIER_RARITIES[tier];
  return pickOne(
    rng,
    ELEMENTS.filter((element) => rarities.includes(element.rarity))
  );
}

function elementQuantityFor(element: PeriodicElement, bid: number): number {
  // The order's market value stays around 40% of the bid, so a delivery is a fair haul.
  const units = Math.round((bid * 0.4) / Math.max(1, element.baselineValue));
  return Math.min(MAX_ELEMENT_QUANTITY, Math.max(1, units));
}

function rollPassengerName(rng: SeededRng): string {
  return `${pickOne(rng, PASSENGER_FIRST_NAMES)} ${pickOne(rng, PASSENGER_LAST_NAMES)}`;
}

/** A route slot awaiting its deadline: where it goes and its baseline travel time. */
interface RouteSlot {
  readonly destinationId: string;
  readonly hopCount: number;
  readonly baselineSeconds: number;
  deadline?: DeadlineProfile;
}

function fitsDeadline(slot: RouteSlot, profile: DeadlineProfile): boolean {
  return profile.seconds === null || profile.seconds >= slot.baselineSeconds * MIN_DEADLINE_SLACK;
}

/**
 * Hand out deadlines so every window is offered once where a route is short
 * enough to beat it: tightest windows pick first (from the slots they fit), then
 * leftover slots take a loose filler window. A window never undercuts its route.
 */
function assignDeadlines(rng: SeededRng, slots: readonly RouteSlot[]): void {
  for (const profile of DEADLINE_PROFILES) {
    const open = slots.filter((slot) => !slot.deadline && fitsDeadline(slot, profile));
    if (open.length > 0) {
      // assignDeadlines mutates slot deadlines in place by design (void return).
      // eslint-disable-next-line functional/immutable-data
      pickOne(rng, open).deadline = profile;
    }
  }
  for (const slot of slots) {
    if (slot.deadline) continue;
    const fillers = FILLER_DEADLINE_SECONDS.map(deadlineProfileFor).filter((profile) =>
      fitsDeadline(slot, profile)
    );
    // eslint-disable-next-line functional/immutable-data -- see assignDeadlines above
    slot.deadline = pickOne(rng, fillers);
  }
}

interface RollContext {
  readonly originId: string;
  readonly rng: SeededRng;
}

function rollContract(ctx: RollContext, index: number, slot: RouteSlot): ContractListing {
  const { originId, rng } = ctx;
  const profile = slot.deadline ?? DEADLINE_PROFILES[DEADLINE_PROFILES.length - 1];
  const distanceTier = distanceTierForHops(slot.hopCount);
  const { bidCredits, depositCredits } = priceContract(rng, slot.hopCount, profile);
  const base = {
    id: `contract-${originId}-${index}`,
    distanceTier,
    deadlineBucket: profile.bucket,
    originSystemId: originId,
    destinationSystemId: slot.destinationId,
    hopCount: slot.hopCount,
    timeLimitSeconds: profile.seconds,
    bidCredits,
    depositCredits,
  };
  if (rng() < 0.5) {
    return { ...base, kind: 'passenger', passengerName: rollPassengerName(rng) };
  }
  const element = rollElement(rng, distanceTier);
  return {
    ...base,
    kind: 'element_supply',
    elementSymbol: element.symbol,
    elementQuantity: elementQuantityFor(element, bidCredits),
  };
}

const TIERS: readonly ContractDistanceTier[] = ['local', 'mid_range', 'epic'];

/**
 * Contracts per tier for one port. A tier with no Starport at its hop distance
 * hands its share to the nearest tier that has one, so a port still offers a full
 * board whenever any other Starport is reachable.
 */
function allocateTierCounts(
  pools: Readonly<Record<ContractDistanceTier, readonly string[]>>
): Readonly<Record<ContractDistanceTier, number>> {
  const stocked = TIERS.filter((tier) => pools[tier].length > 0);
  const tierGap = (a: ContractDistanceTier, b: ContractDistanceTier): number =>
    Math.abs(TIERS.indexOf(a) - TIERS.indexOf(b));
  const heirOf = (tier: ContractDistanceTier): ContractDistanceTier | undefined =>
    stocked.reduce<ContractDistanceTier | undefined>(
      (best, candidate) =>
        best === undefined || tierGap(candidate, tier) < tierGap(best, tier) ? candidate : best,
      undefined
    );
  const share = (tier: ContractDistanceTier): number =>
    stocked.includes(tier)
      ? TIERS.filter((other) => !stocked.includes(other) && heirOf(other) === tier).reduce(
          (total, other) => total + TIER_COUNTS[other],
          TIER_COUNTS[tier]
        )
      : 0;
  return { local: share('local'), mid_range: share('mid_range'), epic: share('epic') };
}

/** Destination ids for one tier: guaranteed neighbors first, then random picks from the pool. */
function pickDestinations(
  rng: SeededRng,
  tier: ContractDistanceTier,
  wanted: number,
  neighbors: readonly string[],
  pool: readonly string[]
): readonly string[] {
  if (pool.length === 0) return [];
  const guaranteed =
    tier === 'local' && neighbors.length > 0
      ? Array.from(
          { length: GUARANTEED_NEIGHBOR_CONTRACTS },
          (_, i) => neighbors[i % neighbors.length]
        )
      : [];
  const extras = Array.from({ length: wanted - guaranteed.length }, () => pickOne(rng, pool));
  return [...guaranteed, ...extras];
}

/** Deterministically rotates `items` so the guaranteed neighbors vary per port. */
function rotated(rng: SeededRng, items: readonly string[]): readonly string[] {
  if (items.length === 0) return items;
  const start = Math.floor(rng() * items.length);
  return [...items.slice(start), ...items.slice(0, start)];
}

/**
 * Deterministic 20-contract catalog for one Starport across the FULL sector
 * graph: 7 Local (>= 3 aimed at 1-hop Starport neighbors, when one exists),
 * 7 Mid-Range and 6 Epic. Both ends of every contract are Starports; the route may
 * still cross Starport-less systems. Each listing carries a wall-clock window from
 * the 5m…7d / No-deadline spread that its route can actually beat, priced on both
 * axes (hop count x deadline urgency) with an upfront deposit even when untimed. A
 * tier with no Starport at its hop distance gives its share to the nearest tier
 * that has one. Returns [] for a system that is unknown, has no Starport, or has no
 * other Starport to reach.
 * The catalog ignores fog of war; use `getAvailableContractsForPort` for what the
 * player may actually see.
 */
export function generatePortContractCatalog(
  universe: ContractUniverse | GameState,
  systemId: string
): readonly ContractListing[] {
  const origin = lookup(universe.universeNodes, systemId);
  if (!origin?.hasSpaceport) return [];

  const rng = createScopedRng(`${universe.originalSeed}:contract-catalog:${systemId}`);
  const adjacency = buildAdjacency(universe.universeEdges);
  const hops = computeHopCounts(systemId, adjacency);
  const isPort = (id: string): boolean => lookup(universe.universeNodes, id)?.hasSpaceport === true;
  const reachablePorts = Array.from(hops.keys()).filter((id) => id !== systemId && isPort(id));
  const byTier = (tier: ContractDistanceTier): readonly string[] =>
    reachablePorts.filter((id) => distanceTierForHops(hops.get(id) ?? 0) === tier);
  const neighbors = rotated(rng, (adjacency.get(systemId) ?? []).filter(isPort));

  const pools = {
    local: byTier('local'),
    mid_range: byTier('mid_range'),
    epic: byTier('epic'),
  };
  const counts = allocateTierCounts(pools);
  const slots: RouteSlot[] = TIERS.flatMap((tier) =>
    pickDestinations(rng, tier, counts[tier], neighbors, pools[tier])
  ).map((destinationId) => ({
    destinationId,
    hopCount: hops.get(destinationId) ?? 1,
    baselineSeconds: baselineTravelSeconds(universe.universeEdges, systemId, destinationId),
  }));
  assignDeadlines(rng, slots);
  return slots.map((slot, index) => rollContract({ originId: systemId, rng }, index, slot));
}

/**
 * Canonical fog-of-war filter: the contracts at `systemId` the player may see.
 * A listing is exposed only when its destination is revealed AND a legal route to
 * it exists along charted (known/scanned) hyperlanes, and it is not already held.
 * UI code must call this instead of filtering the catalog itself.
 */
export function getAvailableContractsForPort(
  state: AvailableContractsState,
  systemId: string
): readonly ContractListing[] {
  const { knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  return generatePortContractCatalog(state, systemId).filter(
    (contract) =>
      state.revealedNodeIds.includes(contract.destinationSystemId) &&
      findShortestPath(knownEdges, systemId, contract.destinationSystemId) !== null &&
      !state.activeContracts.some((active) => active.id === contract.id)
  );
}

/** Display title for a contract: the passenger's name, or "{qty} {Symbol}". */
export function contractTitle(
  contract: Pick<ContractListing, 'kind' | 'passengerName' | 'elementSymbol' | 'elementQuantity'>
): string {
  return contract.kind === 'passenger'
    ? (contract.passengerName ?? 'Passenger')
    : `${contract.elementQuantity ?? 0} ${contract.elementSymbol ?? ''}`.trim();
}

/**
 * Every system a listing's route passes through, origin to destination, along the
 * charted hyperlanes (the same lowest-energy path that prices its time limit).
 * Keyed by listing id; a listing with no charted route is omitted.
 */
export function getContractRoutes(
  state: GameState,
  listings: readonly ContractListing[]
): Readonly<Record<string, readonly string[]>> {
  const { knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  const routes = listings.reduce<Record<string, readonly string[]>>((acc, listing) => {
    const path = findShortestPath(knownEdges, listing.originSystemId, listing.destinationSystemId);
    return path ? { ...acc, [listing.id]: path } : acc;
  }, {});
  return routes;
}
