/**
 * Deterministic Spaceport Job Board: the static per-port contract catalog and
 * the canonical fog-of-war selector the UI consumes.
 *
 * Pure TypeScript — no React, DOM, Date or Math.random. Every roll comes from a
 * scoped seeded RNG (`originalSeed + ':job-catalog:' + systemId`), so a port
 * always offers the same 14 contracts for a given run seed.
 */
import { lookup } from '@/lib/records';
import type {
  ContractDistanceTier,
  ContractListing,
  ContractRiskTier,
  GameState,
} from './gameStateMachine.types';
import type { RouteEdge, StarNode } from './mapTypes';
import { createScopedRng, pickOne, type SeededRng } from './codexNaming';
import { findShortestPath } from './routeEngine';
import { getEdgeTravelMetrics, getKnownUniverseSubgraph } from './starMapDiscovery';
import { ELEMENTS, type ElementRarity, type PeriodicElement } from '@/lib/elements';

/** Slice of a universe / game state the catalog generator reads. */
export interface ContractUniverse {
  readonly originalSeed: string;
  readonly universeNodes: Readonly<Record<string, StarNode>>;
  readonly universeEdges: readonly RouteEdge[];
}

// ── Tuning tables ────────────────────────────────────────────────────────────

/** Contracts generated per port, by distance tier (14 total). */
const TIER_COUNTS: Readonly<Record<ContractDistanceTier, number>> = {
  local: 5,
  mid_range: 5,
  epic: 4,
};

/** Local tier guarantees this many contracts to 1-hop direct neighbors. */
const GUARANTEED_NEIGHBOR_CONTRACTS = 3;

/** Base payout window (CR) per distance tier; the risk tier moves the bid within it. */
const BID_RANGE: Readonly<Record<ContractDistanceTier, readonly [number, number]>> = {
  local: [150, 450],
  mid_range: [500, 1200],
  epic: [1500, 4500],
};

interface RiskProfile {
  /** Multiplier on the baseline travel time. */
  readonly timeFactor: number;
  /** Upfront collateral as a share of the bid. */
  readonly depositRate: number;
  /** Shifts the bid toward the top of the tier window. */
  readonly bidShift: number;
}

const RISK_PROFILES: Readonly<Record<ContractRiskTier, RiskProfile>> = {
  standard: { timeFactor: 1.8, depositRate: 0.1, bidShift: 0 },
  priority: { timeFactor: 1.2, depositRate: 0.25, bidShift: 0.25 },
  rush: { timeFactor: 0.95, depositRate: 0.4, bidShift: 0.5 },
};

const RISK_TIERS: readonly ContractRiskTier[] = ['standard', 'priority', 'rush'];

/** Highest element rarity a contract tier may request. */
const TIER_RARITIES: Readonly<Record<ContractDistanceTier, readonly ElementRarity[]>> = {
  local: ['common', 'uncommon'],
  mid_range: ['common', 'uncommon', 'rare'],
  epic: ['uncommon', 'rare', 'epic'],
};

const MAX_ELEMENT_QUANTITY = 25;

// Passenger names: a first + last pool. The last-name pool never overlaps the
// Star Codex scientist surnames, so a passenger can never read like a system.
export const PASSENGER_FIRST_NAMES = [
  'Amara',
  'Bastian',
  'Calista',
  'Dmitri',
  'Esme',
  'Farid',
  'Greta',
  'Hiroshi',
  'Imani',
  'Joaquin',
  'Katya',
  'Lucian',
  'Mireille',
  'Nikhil',
  'Odalys',
  'Pavel',
  'Quinn',
  'Rosalind',
  'Soren',
  'Talia',
  'Ulises',
  'Valeria',
  'Wendell',
  'Ximena',
  'Yusuf',
  'Zora',
  'Anselm',
  'Britta',
  'Caspian',
  'Delphine',
] as const;

export const PASSENGER_LAST_NAMES = [
  'Okafor',
  'Lindqvist',
  'Moreau',
  'Castellanos',
  'Varga',
  'Tanaka',
  'Abernathy',
  'Kowalski',
  'Dragomir',
  'Nakamura',
  'Fontaine',
  'Mbeki',
  'Halloran',
  'Petrov',
  'Oyelaran',
  'Brandt',
  'Quispe',
  'Sorensen',
  'Haddad',
  'Whitlock',
  'Ibarra',
  'Novak',
  'Delacroix',
  'Achterberg',
  'Yamashita',
  'Valdez',
  'Ostrowski',
  'Kimathi',
  'Larkspur',
  'Montague',
  'Rasmussen',
  'Tolliver',
] as const;

// ── Graph helpers ────────────────────────────────────────────────────────────

function buildAdjacency(edges: readonly RouteEdge[]): ReadonlyMap<string, readonly string[]> {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    adjacency.set(edge.sourceId, [...(adjacency.get(edge.sourceId) ?? []), edge.targetId]);
    adjacency.set(edge.targetId, [...(adjacency.get(edge.targetId) ?? []), edge.sourceId]);
  }
  return adjacency;
}

/** Breadth-first hop counts from `originId` across the full sector graph. */
function computeHopCounts(
  originId: string,
  adjacency: ReadonlyMap<string, readonly string[]>
): ReadonlyMap<string, number> {
  const hops = new Map<string, number>([[originId, 0]]);
  let frontier: readonly string[] = [originId];
  while (frontier.length > 0) {
    const next = frontier.flatMap((id) =>
      (adjacency.get(id) ?? []).filter((neighbor) => {
        if (hops.has(neighbor)) return false;
        hops.set(neighbor, (hops.get(id) ?? 0) + 1);
        return true;
      })
    );
    frontier = next;
  }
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

// ── Contract rolls ───────────────────────────────────────────────────────────

function rollBid(rng: SeededRng, tier: ContractDistanceTier, risk: ContractRiskTier): number {
  const [low, high] = BID_RANGE[tier];
  const position = Math.min(1, rng() * 0.5 + RISK_PROFILES[risk].bidShift);
  return low + Math.round((high - low) * position);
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

interface RollContext {
  readonly universe: ContractUniverse;
  readonly originId: string;
  readonly hops: ReadonlyMap<string, number>;
  readonly rng: SeededRng;
}

function rollContract(ctx: RollContext, index: number, destinationId: string): ContractListing {
  const { universe, originId, hops, rng } = ctx;
  const hopCount = hops.get(destinationId) ?? 1;
  const distanceTier = distanceTierForHops(hopCount);
  const riskTier = pickOne(rng, RISK_TIERS);
  const profile = RISK_PROFILES[riskTier];
  const baseline = baselineTravelSeconds(universe.universeEdges, originId, destinationId);
  const bidCredits = rollBid(rng, distanceTier, riskTier);
  const base = {
    id: `job-${originId}-${index}`,
    distanceTier,
    riskTier,
    originSystemId: originId,
    destinationSystemId: destinationId,
    hopCount,
    timeLimitSeconds: Math.max(1, Math.round(baseline * profile.timeFactor)),
    bidCredits,
    depositCredits: Math.max(1, Math.round(bidCredits * profile.depositRate)),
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

/** Destination ids for one tier: guaranteed neighbors first, then random picks from the pool. */
function pickDestinations(
  rng: SeededRng,
  tier: ContractDistanceTier,
  neighbors: readonly string[],
  pool: readonly string[]
): readonly string[] {
  const wanted = TIER_COUNTS[tier];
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
 * Deterministic 14-contract catalog for one Spaceport across the FULL sector
 * graph: 5 Local (>= 3 aimed at 1-hop neighbors), 5 Mid-Range and 4 Epic.
 * A tier with no systems at its hop distance contributes nothing. Returns [] for
 * a system that is unknown or has no Spaceport. The catalog ignores fog of war;
 * use `getAvailableJobsForPort` for what the player may actually see.
 */
export function generatePortContractCatalog(
  universe: ContractUniverse | GameState,
  systemId: string
): readonly ContractListing[] {
  const origin = lookup(universe.universeNodes, systemId);
  if (!origin?.hasSpaceport) return [];

  const rng = createScopedRng(`${universe.originalSeed}:job-catalog:${systemId}`);
  const adjacency = buildAdjacency(universe.universeEdges);
  const hops = computeHopCounts(systemId, adjacency);
  const reachable = Array.from(hops.keys()).filter((id) => id !== systemId);
  const byTier = (tier: ContractDistanceTier): readonly string[] =>
    reachable.filter((id) => distanceTierForHops(hops.get(id) ?? 0) === tier);
  const neighbors = rotated(rng, adjacency.get(systemId) ?? []);

  const destinations = (['local', 'mid_range', 'epic'] as const).flatMap((tier) =>
    pickDestinations(rng, tier, neighbors, byTier(tier))
  );
  const ctx: RollContext = { universe, originId: systemId, hops, rng };
  return destinations.map((destinationId, index) => rollContract(ctx, index, destinationId));
}

/**
 * Canonical fog-of-war filter: the contracts at `systemId` the player may see.
 * A listing is exposed only when its destination is revealed AND a legal route to
 * it exists along charted (known/scanned) hyperlanes, and it is not already held.
 * UI code must call this instead of filtering the catalog itself.
 */
export function getAvailableJobsForPort(
  state: GameState,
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
  const routes: Record<string, readonly string[]> = {};
  for (const listing of listings) {
    const path = findShortestPath(knownEdges, listing.originSystemId, listing.destinationSystemId);
    if (path) routes[listing.id] = path;
  }
  return routes;
}
