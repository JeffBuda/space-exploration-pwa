/**
 * QA-003 — Deterministic Headless Endgame Playthrough Bot.
 *
 * Drives the pure `gameReducer` from `INSTALL_GATE` → Sol → … → `CODEX_VICTORY`
 * (all 118 Periodic Table elements discovered) across a basket of procedural
 * seeds, entirely in memory: no browser, no DOM, no React, no wall-clock reads
 * inside the game logic. Everything is deterministic: the same seed + adversity
 * profile always produces the same action trail.
 *
 * Layout of this file:
 *   1. Solver      — `solveNextAction(state)`; a pure heuristic agent.
 *   2. World       — a seeded adversity injector (pirate ambushes, breaches,
 *                    unsafe touchdowns) that exercises the hazard branches.
 *   3. Harness     — `runSimulation`: loop, logging, stop-loss, SLA timing.
 *   4. Black box   — `formatFailureDump`: the full decision trail + state deltas.
 *   5. Suite       — the seed basket, SLA/step-cap assertions, and self-tests of
 *                    the failure-reporting machinery.
 *
 * Modelling notes (the reducer is deliberately thin, so the "world" supplies
 * what the UI normally supplies):
 *  - Timers are advanced with a single `TICK` of the remaining duration.
 *  - Mining time is engine-owned: the bot pays every extraction cycle by
 *    ticking the clock (`TICK`), so simulated game time is tracked and reported.
 *  - Pirates are a seeded property of hyperlanes (`RouteEdge.hasPirates`); the
 *    engine ambushes the first hop through one. The optimal response is
 *    `EVASIVE_MANEUVERS` (tap until the evasion meter fills); the engine decides the toll if
 *    the pirates drain the meter first.
 *  - Contracts: at every Spaceport the bot recharges, boards the Job Board and takes
 *    every contract whose whole delivery tour fits its energy and deadlines (up to the
 *    4-slot cap, any tier, passenger or supply), then flies the tour and turns each
 *    order in. Cargo for supply orders is reserved from arbitrage sales. Every step is
 *    audited against the engine's contract rules (deposit, payout, slot cap, clocks,
 *    expiry notices), so the full playthrough doubles as a contract-mechanic soak test.
 *  - Unsafe landings are never chosen by the bot. The world can force one
 *    (`ADVANCE_LANDING` with `safety: 'Unsafe'`) and can breach an ambush
 *    (`PIRATE_BREACH`) to exercise tow recovery and the pirate-loss branch.
 */
import { describe, expect, test } from 'vitest';
import {
  createInitialGameState,
  gameReducer,
  type GameAction,
  type GamePhase,
  type GameState,
} from '@/engine/gameStateMachine';
import type {
  ActiveContract,
  CelestialBody,
  ContractListing,
} from '@/engine/gameStateMachine.types';
import { getDeliveryBlocker } from '@/engine/gameStateMachine.contracts';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { createScopedRng } from '@/engine/codexNaming';
import { GAME_CONSTANTS, MAX_ACTIVE_CONTRACTS, TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import {
  DISCOVERY_CONSTANTS,
  getEdgeTravelMetrics,
  getKnownUniverseSubgraph,
} from '@/engine/starMapDiscovery';
import { withStateTransitionLogging, type StateTransitionLogEntry } from '@/engine/stateLogger';
import { ELEMENTS, type ElementRarity, type PeriodicElement } from '@/lib/elements';
import { miningCycleSeconds } from '@/engine/mining';
import { getPortMarket, type PortMarket } from '@/lib/market';
import { deepFreeze } from '@/test/deepFreeze';

// ── Budgets & tunables ───────────────────────────────────────────────────────

const MAX_ACTIONS = 10_000;
/**
 * Wall-clock budget for the whole basket. The bot now also plans and audits contract
 * tours (~30% more actions), and CI runs this file next to the rest of the node suite
 * (~2.3x slower than alone), so the budget has headroom for a loaded runner. v8
 * coverage instrumentation (COVERAGE_RUN, see vite.config.ts) slows the bot a further
 * ~3x; the SLA guards regressions, not instrumentation.
 */
const SLA_MS = process.env.COVERAGE_RUN ? 15_000 : 10_000;
/** Bot-side inventory limit: surplus mining stops once the hold reaches this. */
const HOLD_LIMIT_UNITS = 40;
const SURPLUS_SWEEP_UNITS = 10;
const STALL_LIMIT = 3;
const SECONDS_PER_ENERGY = 60 / GAME_CONSTANTS.PASSIVE_SOLAR_REGEN_PER_MIN;
const RARITY_WEIGHT: Readonly<Record<ElementRarity, number>> = {
  common: 1,
  uncommon: 2,
  rare: 4,
  epic: 8,
  legendary: 16,
};
const HIGH_TIER: ReadonlySet<ElementRarity> = new Set(['rare', 'epic', 'legendary']);
/** Highest ask multiplier the market can charge (see `lib/market.ts`). */
const MAX_ASK_MULTIPLIER = 1.8;
const UNSAFE_SYSTEM_SCORE_FACTOR = 0.7;

// ═════════════════════════════════════════════════════════════════════════════
// 1. SOLVER
// ═════════════════════════════════════════════════════════════════════════════

export interface Decision {
  readonly action: GameAction;
  readonly reason: string;
}

type TradeAction = Extract<GameAction, { type: 'EXECUTE_TRADE' }>;

const decide = (action: GameAction, reason: string): Decision => ({ action, reason });

const ELEMENT_BY_SYMBOL: ReadonlyMap<string, PeriodicElement> = new Map(
  ELEMENTS.map((e) => [e.symbol, e])
);

function elementOf(symbol: string): PeriodicElement {
  const element = ELEMENT_BY_SYMBOL.get(symbol);
  if (!element) throw new Error(`Unknown element symbol "${symbol}"`);
  return element;
}

function discoveredSet(state: GameState): ReadonlySet<number> {
  return new Set(state.discoveredElementIds);
}

function undiscoveredSymbols(state: GameState, symbols: readonly string[]): string[] {
  const have = discoveredSet(state);
  return symbols.filter((symbol) => !have.has(elementOf(symbol).atomicNumber));
}

function missingElements(state: GameState): PeriodicElement[] {
  const have = discoveredSet(state);
  return ELEMENTS.filter((e) => !have.has(e.atomicNumber));
}

function weightOf(symbols: readonly string[]): number {
  return symbols.reduce((sum, symbol) => sum + RARITY_WEIGHT[elementOf(symbol).rarity], 0);
}

function cargoUnits(state: GameState): number {
  return Object.values(state.cargo).reduce((sum, qty) => sum + qty, 0);
}

function bodiesHere(state: GameState): readonly CelestialBody[] {
  return state.universeBodies[state.currentLocationId] ?? [];
}

function selectedBody(state: GameState): CelestialBody | undefined {
  return bodiesHere(state).find((b) => b.id === state.selectedBodyId);
}

function wait(seconds: number, reason: string): Decision {
  const deltaSeconds = Math.max(1, Math.ceil(seconds));
  return decide({ type: 'TICK', payload: { deltaMs: deltaSeconds * 1000, deltaSeconds } }, reason);
}

function waitForEnergy(state: GameState, needed: number, reason: string): Decision {
  return wait((needed - state.currentEnergy) * SECONDS_PER_ENERGY + 1, reason);
}

// ── Market arbitrage ─────────────────────────────────────────────────────────

const marketCache = new Map<string, PortMarket>();

function marketFor(systemId: string): PortMarket {
  const cached = marketCache.get(systemId);
  if (cached) return cached;
  const market = getPortMarket(systemId);
  marketCache.set(systemId, market);
  return market;
}

function tradeAction(
  direction: 'BUY' | 'SELL',
  element: PeriodicElement,
  quantity: number,
  price: number
): TradeAction {
  const payload = { direction, symbol: element.symbol, quantity, price };
  return { type: 'EXECUTE_TRADE', payload: { ...payload, atomicNumber: element.atomicNumber } };
}

function planSells(state: GameState, market: PortMarket): TradeAction[] {
  return Object.entries(state.cargo)
    .map(([symbol, qty]) => ({
      element: elementOf(symbol),
      qty: qty - reservedUnits(state, symbol),
    }))
    .filter(({ qty }) => qty > 0)
    .sort((a, b) => market.prices[b.element.symbol].bid - market.prices[a.element.symbol].bid)
    .map(({ element, qty }) =>
      tradeAction('SELL', element, qty, market.prices[element.symbol].bid)
    );
}

function planBuys(state: GameState, market: PortMarket, credits: number): TradeAction[] {
  const wanted = missingElements(state)
    .filter((e) => HIGH_TIER.has(e.rarity))
    .sort((a, b) => market.prices[a.symbol].ask - market.prices[b.symbol].ask);
  const buys: TradeAction[] = [];
  let budget = credits;
  for (const element of wanted) {
    const ask = market.prices[element.symbol].ask;
    if (ask > budget) continue;
    buys.push(tradeAction('BUY', element, 1, ask));
    budget -= ask;
  }
  return buys;
}

/**
 * Arbitrage plan for a port: sell the whole hold (highest bid first), then buy
 * every affordable *missing high-tier* element, cheapest ask first. Common
 * elements are mined instead. The plan is only worth executing when it buys
 * something, or when the hold is full and must be cleared.
 */
function planTrades(state: GameState, systemId: string): TradeAction[] {
  const market = marketFor(systemId);
  const sells = planSells(state, market);
  const proceeds = sells.reduce(
    (sum, t) => sum + Math.floor(t.payload.price * t.payload.quantity),
    0
  );
  const buys = planBuys(state, market, state.credits + proceeds);
  const holdFull = cargoUnits(state) >= HOLD_LIMIT_UNITS;
  return buys.length > 0 || holdFull ? [...sells, ...buys] : [];
}

function canTradeHere(state: GameState): boolean {
  const node = state.universeNodes[state.currentLocationId];
  return (node?.hasSpaceport ?? false) && planTrades(state, state.currentLocationId).length > 0;
}

/** Whether extra (non-discovery) mining could still pay for a missing high-tier element. */
function surplusWanted(state: GameState): boolean {
  const highTier = missingElements(state).filter((e) => HIGH_TIER.has(e.rarity));
  if (highTier.length === 0) return false;
  const cheapest = Math.min(...highTier.map((e) => e.baselineValue));
  return state.credits < cheapest * MAX_ASK_MULTIPLIER;
}

function sweepWanted(state: GameState, body: CelestialBody): boolean {
  return (
    surplusWanted(state) && cargoUnits(state) < HOLD_LIMIT_UNITS && body.minableElements.length > 0
  );
}

// ── Contracts (Job Board) ────────────────────────────────────────────────────

/**
 * Contracts the bot has already taken this run. The Job Board deterministically
 * re-offers a contract after it is delivered or expires, so without this memory the
 * bot would farm the same listing forever. Reset by `runSimulation`.
 */
const botContractIds = new Set<string>();

interface TourStop {
  readonly id: string;
  /** Seconds left to reach this stop. */
  /** Seconds the stop must be reached within; `UNTIMED` for a contract with no deadline. */
  readonly deadline: number;
}

/** Stand-in deadline for a contract that never expires. */
const UNTIMED = Number.MAX_SAFE_INTEGER;

interface TourPlan {
  readonly energy: number;
}

type KnownSubgraph = ReturnType<typeof getKnownUniverseSubgraph>;

// Copy-on-write keeps these arrays referentially stable until the map actually
// changes, so the fog-of-war subgraph and its Dijkstra tables are cached on identity.
const subgraphCache = new WeakMap<object, WeakMap<object, KnownSubgraph>>();
const tableCache = new WeakMap<object, Map<string, PathTable>>();

function knownSubgraph(state: GameState): KnownSubgraph {
  const byScanned = subgraphCache.get(state.revealedNodeIds) ?? new WeakMap();
  subgraphCache.set(state.revealedNodeIds, byScanned);
  const cached = byScanned.get(state.scannedSystemIds);
  if (cached) return cached;
  const graph = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds
  );
  byScanned.set(state.scannedSystemIds, graph);
  return graph;
}

const jobsCache = new WeakMap<object, WeakMap<object, Map<string, readonly ContractListing[]>>>();

/**
 * The fog-filtered board for a port, cached while the charted map is unchanged (the
 * engine's own filter is the source of truth; only held contracts are removed here).
 */
function offersAt(state: GameState, systemId: string): readonly ContractListing[] {
  const byScanned = jobsCache.get(state.revealedNodeIds) ?? new WeakMap();
  jobsCache.set(state.revealedNodeIds, byScanned);
  const bySystem =
    byScanned.get(state.scannedSystemIds) ?? new Map<string, readonly ContractListing[]>();
  byScanned.set(state.scannedSystemIds, bySystem);
  const board =
    bySystem.get(systemId) ??
    getAvailableContractsForPort({ ...state, activeContracts: [] }, systemId);
  bySystem.set(systemId, board);
  const held = contractIds(state);
  return board.filter((listing) => !held.has(listing.id));
}

function pathTable(edges: readonly RouteEdge[], source: string): PathTable {
  const bySource = tableCache.get(edges) ?? new Map<string, PathTable>();
  tableCache.set(edges, bySource);
  const cached = bySource.get(source);
  if (cached) return cached;
  const table = shortestPaths(edges, source);
  bySource.set(source, table);
  return table;
}

function pathSeconds(state: GameState, from: string, stops: readonly string[]): number {
  let at = from;
  let seconds = 0;
  for (const stop of stops) {
    seconds += legMetrics(state, at, stop).durationSeconds;
    at = stop;
  }
  return seconds;
}

function nearestStop(table: PathTable, pending: readonly TourStop[]): TourStop {
  const rank = (s: TourStop): number => table.dist.get(s.id) ?? Infinity;
  return [...pending].sort((a, b) => rank(a) - rank(b) || a.deadline - b.deadline)[0];
}

/**
 * Nearest-neighbour delivery tour over the known map. Null when a stop is unreachable
 * or a deadline cannot be met by pure travel time; otherwise the total energy needed.
 */
function planTour(state: GameState, stops: readonly TourStop[]): TourPlan | null {
  const edges = knownSubgraph(state).knownEdges;
  let at = state.currentLocationId;
  let pending = stops;
  let elapsed = 0;
  let energy = 0;
  while (pending.length > 0) {
    const table = pathTable(edges, at);
    if (pending.some((s) => !table.dist.has(s.id))) return null;
    const next = nearestStop(table, pending);
    elapsed += pathSeconds(state, at, pathTo(table, at, next.id));
    if (elapsed > next.deadline - 1) return null;
    energy += table.dist.get(next.id) ?? 0;
    at = next.id;
    pending = pending.filter((s) => s !== next);
  }
  return { energy };
}

function reservedUnits(state: GameState, symbol: string): number {
  return state.activeContracts
    .filter((c) => c.kind === 'element_supply' && c.elementSymbol === symbol)
    .reduce((sum, c) => sum + (c.elementQuantity ?? 0), 0);
}

function cargoCovers(state: GameState, listing: ContractListing): boolean {
  if (listing.kind !== 'element_supply') return true;
  const symbol = listing.elementSymbol ?? '';
  const free = (state.cargo[symbol] ?? 0) - reservedUnits(state, symbol);
  return free >= (listing.elementQuantity ?? 0);
}

/** An active contract the bot can still deliver (time left and, for supply orders, the cargo). */
function isPursuable(state: GameState, contract: ActiveContract): boolean {
  if (contract.remainingSeconds !== null && contract.remainingSeconds <= 0) return false;
  if (contract.kind !== 'element_supply') return true;
  return (state.cargo[contract.elementSymbol ?? ''] ?? 0) >= (contract.elementQuantity ?? 0);
}

/** Nearest system (by energy) holding a deliverable active contract, or null. */
function contractGoal(state: GameState): string | null {
  const stops = state.activeContracts
    .filter((c) => isPursuable(state, c) && c.destinationSystemId !== state.currentLocationId)
    .map((c) => ({ id: c.destinationSystemId, deadline: c.remainingSeconds ?? UNTIMED }));
  if (stops.length === 0) return null;
  const table = pathTable(knownSubgraph(state).knownEdges, state.currentLocationId);
  const reachable = stops.filter((s) => table.dist.has(s.id));
  return reachable.length === 0 ? null : nearestStop(table, reachable).id;
}

function deliverableHere(state: GameState): ActiveContract | undefined {
  return state.activeContracts.find((c) => getDeliveryBlocker(state, c) === null);
}

interface ContractPick {
  readonly listing: ContractListing;
  readonly energy: number;
}

/**
 * Best contract to take at the current port: highest payout per energy among the
 * listings whose whole delivery tour (with the contracts already held) fits the
 * energy budget and every deadline. With nothing held the bot may first recharge, so
 * the budget is a full tank; otherwise it is the energy on hand (waiting would burn
 * the clocks of the contracts it already carries).
 */
function pickContract(state: GameState): ContractPick | null {
  const key = [
    state.activeContracts,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.cargo,
    state.currentLocationId,
    state.credits,
    state.currentEnergy,
  ];
  if (lastPick?.key.every((part, i) => part === key[i])) return lastPick.pick;
  const pick = choosePick(state);
  lastPick = { key, pick };
  return pick;
}

/** The bot polls the same dock state several times per visit; remember the last verdict. */
let lastPick: { key: readonly unknown[]; pick: ContractPick | null } | null = null;

function choosePick(state: GameState): ContractPick | null {
  const here = state.currentLocationId;
  if (state.activeContracts.length >= MAX_ACTIVE_CONTRACTS) return null;
  if (!state.universeNodes[here]?.hasSpaceport) return null;
  const budget = state.activeContracts.length === 0 ? state.maxEnergy : state.currentEnergy;
  const held = state.activeContracts
    .filter((c) => isPursuable(state, c))
    .map((c) => ({ id: c.destinationSystemId, deadline: c.remainingSeconds ?? UNTIMED }));
  let best: (ContractPick & { score: number }) | null = null;
  for (const listing of offersAt(state, here)) {
    if (botContractIds.has(listing.id) || listing.depositCredits > state.credits) continue;
    if (!cargoCovers(state, listing)) continue;
    const stop = { id: listing.destinationSystemId, deadline: listing.timeLimitSeconds ?? UNTIMED };
    const plan = planTour(state, [...held, stop]);
    if (!plan || plan.energy > budget) continue;
    const score = listing.bidCredits / (plan.energy + 1);
    if (best === null || score > best.score) best = { listing, energy: plan.energy, score };
  }
  return best;
}

function completeHere(state: GameState): Decision | null {
  const contract = deliverableHere(state);
  if (!contract) return null;
  const payload = { contractId: contract.id };
  return decide({ type: 'COMPLETE_CONTRACT', payload }, `deliver ${contract.id}`);
}

/** Dock behaviour for contracts: turn in deliverables, board the job board, or set off to deliver. */
function decideContractsAtDock(state: GameState): Decision | null {
  const delivery = completeHere(state);
  if (delivery) return delivery;
  const pick = pickContract(state);
  if (pick) {
    if (state.activeContracts.length === 0 && state.currentEnergy < state.maxEnergy) {
      return waitForEnergy(state, state.maxEnergy, 'recharge before taking contracts');
    }
    return state.gamePhase === 'SPACEPORT_WELCOME'
      ? decide({ type: 'ENTER_JOB_BOARD' }, `job board: ${pick.listing.id}`)
      : decide({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } }, 'job board');
  }
  return contractGoal(state) ? decideNavigation(state) : null;
}

function decideJobBoard(state: GameState): Decision {
  const delivery = completeHere(state);
  if (delivery) return delivery;
  const pick = pickContract(state);
  if (!pick || pick.energy > state.currentEnergy) {
    return decide({ type: 'LEAVE_JOB_BOARD' }, 'no feasible contracts left');
  }
  botContractIds.add(pick.listing.id);
  const { listing } = pick;
  return decide(
    { type: 'ACCEPT_CONTRACT', payload: { contract: listing } },
    `accept ${listing.id} (${listing.distanceTier}, ${listing.deadlineBucket}) +${listing.bidCredits}`
  );
}

// ── Navigation ───────────────────────────────────────────────────────────────

interface PathTable {
  readonly dist: ReadonlyMap<string, number>;
  readonly prev: ReadonlyMap<string, string>;
}

function buildAdjacency(edges: readonly RouteEdge[]): Map<string, { to: string; cost: number }[]> {
  const adjacency = new Map<string, { to: string; cost: number }[]>();
  const link = (from: string, to: string, cost: number): void => {
    adjacency.set(from, [...(adjacency.get(from) ?? []), { to, cost }]);
  };
  for (const edge of edges) {
    const cost = getEdgeTravelMetrics(edge.distanceLY).energyCost;
    link(edge.sourceId, edge.targetId, cost);
    link(edge.targetId, edge.sourceId, cost);
  }
  return adjacency;
}

function nearestOpenNode(dist: Map<string, number>, done: ReadonlySet<string>): string | null {
  let best: string | null = null;
  for (const [id, d] of dist) {
    if (done.has(id)) continue;
    best ??= id;
    const bestDist = dist.get(best) ?? Infinity;
    if (d < bestDist || (d === bestDist && id < best)) best = id;
  }
  return best;
}

/** Energy-cost Dijkstra over the known subgraph (graph is small: ≤ ~54 nodes). */
function shortestPaths(edges: readonly RouteEdge[], source: string): PathTable {
  const adjacency = buildAdjacency(edges);
  const dist = new Map<string, number>([[source, 0]]);
  const prev = new Map<string, string>();
  const done = new Set<string>();
  for (let cur = nearestOpenNode(dist, done); cur !== null; cur = nearestOpenNode(dist, done)) {
    done.add(cur);
    const base = dist.get(cur) ?? 0;
    for (const { to, cost } of adjacency.get(cur) ?? []) {
      if (done.has(to) || (dist.get(to) ?? Infinity) <= base + cost) continue;
      dist.set(to, base + cost);
      prev.set(to, cur);
    }
  }
  return { dist, prev };
}

/** Stops from (excluding) `source` to (including) `target`. */
function pathTo(table: PathTable, source: string, target: string): string[] {
  const stops: string[] = [];
  for (let cursor = target; cursor !== source;) {
    stops.unshift(cursor);
    const parent = table.prev.get(cursor);
    if (parent === undefined) throw new Error(`No known path ${source} → ${target}`);
    cursor = parent;
  }
  return stops;
}

function hintWeight(state: GameState, node: StarNode): number {
  return weightOf(undiscoveredSymbols(state, node.resourceHints));
}

function scoreHintTarget(state: GameState, node: StarNode, energyCost: number): number {
  const factor = node.safety === 'Unsafe' ? UNSAFE_SYSTEM_SCORE_FACTOR : 1;
  return (hintWeight(state, node) * factor) / (energyCost + 1);
}

interface KnownMap {
  readonly nodes: Readonly<Record<string, StarNode>>;
  readonly table: PathTable;
}

function knownMap(state: GameState): KnownMap {
  const { knownNodes, knownEdges } = knownSubgraph(state);
  return { nodes: knownNodes, table: pathTable(knownEdges, state.currentLocationId) };
}

/** Best revealed system by (undiscovered rarity weight) ÷ (energy cost + 1). */
function bestHintTarget(state: GameState, map: KnownMap): string | null {
  let best: { id: string; score: number } | null = null;
  for (const node of Object.values(map.nodes)) {
    const cost = map.table.dist.get(node.id);
    if (node.id === state.currentLocationId || cost === undefined) continue;
    const score = scoreHintTarget(state, node, cost);
    const better =
      best === null || score > best.score || (score === best.score && node.id < best.id);
    if (score > 0 && better) best = { id: node.id, score };
  }
  return best?.id ?? null;
}

/** Nearest revealed system that has not been scanned yet (fog-of-war frontier). */
function nearestUnscanned(state: GameState, map: KnownMap): string | null {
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

function isScannedHere(state: GameState): boolean {
  return state.scannedSystemIds.includes(state.currentLocationId);
}

/**
 * Where to go next, as a stop list from the current system. Priority:
 * (0) the nearest system with a deliverable active contract,
 * (1) the revealed system with the best undiscovered-element payoff,
 * (2) once the current system is scanned, the nearest unscanned frontier,
 * (3) otherwise null — the caller scans in place.
 */
function chooseDestination(state: GameState): string[] | null {
  const map = knownMap(state);
  const target =
    contractGoal(state) ??
    bestHintTarget(state, map) ??
    (isScannedHere(state) ? nearestUnscanned(state, map) : null);
  return target === null ? null : pathTo(map.table, state.currentLocationId, target);
}

type LegMetrics = ReturnType<typeof getEdgeTravelMetrics>;
const legCache = new WeakMap<object, Map<string, LegMetrics>>();

function legMetrics(state: GameState, fromId: string, toId: string): LegMetrics {
  const legs = legCache.get(state.universeEdges) ?? new Map<string, LegMetrics>();
  legCache.set(state.universeEdges, legs);
  const key = fromId < toId ? `${fromId}|${toId}` : `${toId}|${fromId}`;
  const cached = legs.get(key);
  if (cached) return cached;
  const edge = state.universeEdges.find(
    (e) =>
      (e.sourceId === fromId && e.targetId === toId) ||
      (e.sourceId === toId && e.targetId === fromId)
  );
  if (!edge) throw new Error(`No hyperlane ${fromId} ↔ ${toId}`);
  const metrics = getEdgeTravelMetrics(edge.distanceLY);
  legs.set(key, metrics);
  return metrics;
}

function engageOrWait(state: GameState): Decision {
  const next = state.activeRoute[0];
  const leg = legMetrics(state, state.currentLocationId, next);
  if (state.currentEnergy < leg.energyCost) {
    return waitForEnergy(state, leg.energyCost, `energy for leg → ${next}`);
  }
  const payload = { firstLegEnergyCost: leg.energyCost, firstLegSeconds: leg.durationSeconds };
  return decide({ type: 'ENGAGE_WARP', payload }, `warp → ${next}`);
}

function continueRoute(state: GameState): Decision {
  const route = state.activeRoute;
  const path = chooseDestination(state);
  if (path && path.length > route.length && route.every((id, i) => id === path[i])) {
    const nodeId = path[route.length];
    return decide({ type: 'PLOT_ROUTE_NODE', payload: { nodeId } }, `plot ${nodeId}`);
  }
  return engageOrWait(state);
}

function scanOrWait(state: GameState): Decision {
  const cost = DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST;
  if (state.currentEnergy < cost) return waitForEnergy(state, cost, 'energy for system scan');
  return decide({ type: 'SCAN_CURRENT_SYSTEM' }, 'no hinted targets: reveal neighbours');
}

/** STAR_MAP behaviour: plot toward unvisited sectors likely to hold undiscovered elements. */
function decideNavigation(state: GameState): Decision {
  if (state.activeRoute.length > 0) return continueRoute(state);
  const path = chooseDestination(state);
  if (path && path.length > 0) {
    return decide({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: path[0] } }, `plot ${path[0]}`);
  }
  if (!isScannedHere(state)) return scanOrWait(state);
  throw new Error(
    `SOLVER_STUCK: nothing to explore at ${state.currentLocationId}; ` +
      `${missingElements(state).length} elements missing`
  );
}

// ── Surface / orbit ──────────────────────────────────────────────────────────

/** Safe local body (by pre-scan resource hints) with the most undiscovered weight. */
function pickLocalBody(state: GameState): CelestialBody | null {
  let best: { body: CelestialBody; weight: number } | null = null;
  for (const body of bodiesHere(state)) {
    const weight = weightOf(undiscoveredSymbols(state, body.resourceHints));
    if (weight > 0 && (best === null || weight > best.weight)) best = { body, weight };
  }
  return best?.body ?? null;
}

function decideDock(state: GameState): Decision {
  const contract = decideContractsAtDock(state);
  if (contract) return contract;
  const docked = state.gamePhase === 'SPACEPORT_WELCOME';
  if (canTradeHere(state)) {
    return docked
      ? decide({ type: 'ENTER_MARKET' }, 'arbitrage plan available')
      : decide({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } }, 'arbitrage plan');
  }
  const body = pickLocalBody(state);
  if (body) {
    return docked
      ? decide({ type: 'UNDOCK_TO_ORBIT' }, `undock for ${body.id}`)
      : decide({ type: 'SELECT_BODY', payload: { bodyId: body.id } }, `scan ${body.id}`);
  }
  return decideNavigation(state);
}

function landingWorthwhile(state: GameState, body: CelestialBody): boolean {
  if (body.safety !== 'Safe') return false;
  return undiscoveredSymbols(state, body.minableElements).length > 0 || sweepWanted(state, body);
}

function decideOrbit(state: GameState): Decision {
  const body = selectedBody(state);
  if (!body) return decide({ type: 'BACK_TO_SYSTEM' }, 'no selected body');
  if (state.scanRemainingSeconds > 0) {
    return wait(state.scanRemainingSeconds, `scan ${body.id}`);
  }
  if (landingWorthwhile(state, body)) {
    return decide({ type: 'APPROACH_LANDING' }, `land on safe ${body.id}`);
  }
  return decide({ type: 'BACK_TO_SYSTEM' }, `${body.id} exhausted or unsafe`);
}

function decideDescent(state: GameState): Decision {
  if (state.descentRemainingSeconds > 0) return wait(state.descentRemainingSeconds, 'descent');
  const safety = selectedBody(state)?.safety ?? 'Safe';
  return decide({ type: 'ADVANCE_LANDING', payload: { safety } }, 'descent complete');
}

/** Select the element, then tick the clock through `cycles` extraction cycles. */
function mineAction(state: GameState, symbol: string, cycles: number, reason: string): Decision {
  if (state.miningElement !== symbol) {
    return decide({ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: symbol } }, reason);
  }
  const seconds = cycles * miningCycleSeconds(symbol) - state.miningProgressSeconds;
  return wait(seconds, `${reason}: ${cycles} cycle(s) of ${symbol}`);
}

/** Highest credits-per-second element on the body (cycle time from the rarity tier). */
function bestSweepSymbol(body: CelestialBody): string {
  const rate = (symbol: string): number => {
    const e = elementOf(symbol);
    return e.baselineValue / miningCycleSeconds(symbol);
  };
  return [...body.minableElements].sort((a, b) => rate(b) - rate(a) || (a < b ? -1 : 1))[0];
}

function decideMining(state: GameState): Decision {
  const body = selectedBody(state);
  if (!body) return decide({ type: 'TAKE_OFF' }, 'no selected body');
  const [next] = undiscoveredSymbols(state, body.minableElements);
  if (next) return mineAction(state, next, 1, `discover ${next}`);
  if (sweepWanted(state, body)) {
    const units = Math.min(SURPLUS_SWEEP_UNITS, HOLD_LIMIT_UNITS - cargoUnits(state));
    return mineAction(state, bestSweepSymbol(body), units, 'surplus mining for arbitrage');
  }
  return decide({ type: 'TAKE_OFF' }, 'hold full or body exhausted');
}

// ── Market / hazards ─────────────────────────────────────────────────────────

function decideMarket(state: GameState): Decision {
  const [trade] = planTrades(state, state.currentLocationId);
  if (!trade) return decide({ type: 'LEAVE_MARKET' }, 'no profitable trades left');
  const { direction, symbol, quantity, price } = trade.payload;
  return decide(trade, `${direction} ${quantity} ${symbol} @ ${price}`);
}

function decideTransit(state: GameState): Decision {
  const hop = state.activeHop;
  if (!hop) throw new Error('SOLVER_STUCK: IN_TRANSIT without an activeHop');
  return wait(hop.remainingSeconds, `transit ${hop.fromNodeId} → ${hop.toNodeId}`);
}

function decidePirateLoss(state: GameState): Decision {
  const destinationHasSpaceport =
    state.universeNodes[state.currentLocationId]?.hasSpaceport ?? false;
  const payload = { destinationHasSpaceport };
  return decide(
    { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload },
    'accept the engine-applied toll, resume transit'
  );
}

const PHASE_DECIDERS: Readonly<Record<GamePhase, (state: GameState) => Decision>> = {
  INSTALL_GATE: () =>
    decide(
      { type: 'COMPLETE_INSTALL', payload: { isStandalone: true, existingRun: false } },
      'install, start new run at Sol'
    ),
  SPACEPORT_WELCOME: decideDock,
  STAR_SYSTEM_HUB: decideDock,
  SPACEPORT_MARKET: decideMarket,
  SPACEPORT_JOB_BOARD: decideJobBoard,
  IN_TRANSIT: decideTransit,
  // Optimal survival: tap Evasive Maneuvers at full combo (keeps cargo, costs nothing).
  PIRATE_ENCOUNTER: () =>
    decide({ type: 'EVASIVE_MANEUVERS', payload: { comboTier: 10 } }, 'evasive maneuvers'),
  PIRATE_LOSS: decidePirateLoss,
  ORBITING_BODY: decideOrbit,
  LANDING_APPROACH: decideDescent,
  // Optimal survival: the tow is the only exit; the bot never lands on Unsafe by choice.
  UNSAFE_RECOVERY: () => decide({ type: 'ACCEPT_TOW_RECOVERY' }, 'accept tow to last port'),
  LANDED_MINING: decideMining,
  CODEX_VICTORY: () => {
    throw new Error('SOLVER_ERROR: asked for an action after CODEX_VICTORY');
  },
};

export function solveNextActionWithReason(state: GameState): Decision {
  return PHASE_DECIDERS[state.gamePhase](state);
}

/** Deterministic heuristic agent: inspects phase + inventory and returns the next action. */
export function solveNextAction(state: GameState): GameAction {
  return solveNextActionWithReason(state).action;
}

// ═════════════════════════════════════════════════════════════════════════════
// 2. WORLD (seeded adversity)
// ═════════════════════════════════════════════════════════════════════════════

export interface AdversityProfile {
  /** Chance an ambush (seeded onto the lane by the universe) breaches before the pulse lands. */
  readonly breachRate: number;
  /** Chance a landing approach ends in an Unsafe touchdown (→ UNSAFE_RECOVERY). */
  readonly unsafeTouchdownRate: number;
}

interface WorldEvent {
  readonly action: GameAction;
  readonly note: string;
}

interface World {
  next(state: GameState): WorldEvent | null;
}

/**
 * Creates a world that rolls at most once per phase "episode" (a fresh entry
 * into a phase), so every hazard is a single deterministic draw from the seed.
 */
function createWorld(seed: string, profile: AdversityProfile): World {
  const rng = createScopedRng(`${seed}::sim-adversity`);
  let lastPhase: GamePhase | null = null;
  const roll = (chance: number): { hit: boolean; draw: number } => {
    const draw = rng();
    return { hit: draw < chance, draw };
  };
  const event = (action: GameAction, draw: number, note: string): WorldEvent => ({
    action,
    note: `${note} (draw ${draw.toFixed(4)})`,
  });
  return {
    next(state) {
      const entered = state.gamePhase !== lastPhase;
      lastPhase = state.gamePhase;
      if (!entered) return null;
      if (state.gamePhase === 'PIRATE_ENCOUNTER') {
        const { hit, draw } = roll(profile.breachRate);
        return hit ? event({ type: 'PIRATE_BREACH' }, draw, 'pirates breach shields') : null;
      }
      if (state.gamePhase === 'LANDING_APPROACH') {
        const { hit, draw } = roll(profile.unsafeTouchdownRate);
        const unsafe: GameAction = { type: 'ADVANCE_LANDING', payload: { safety: 'Unsafe' } };
        return hit ? event(unsafe, draw, 'unsafe touchdown') : null;
      }
      return null;
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. HARNESS
// ═════════════════════════════════════════════════════════════════════════════

type FailureKind =
  | 'STEP_CAP'
  | 'TIMEOUT'
  | 'RUNTIME_ERROR'
  | 'SOLVER_ERROR'
  | 'STALLED'
  | 'INVARIANT'
  | 'INCOMPLETE_CODEX'
  | 'SLA_EXCEEDED';

interface TrailRecord {
  readonly step: number;
  readonly actor: 'bot' | 'world';
  readonly action: GameAction;
  readonly fromPhase: GamePhase;
  readonly toPhase: GamePhase;
  readonly locationId: string;
  readonly note: string;
}

interface SimStats {
  readonly pirateEncounters: number;
  readonly pirateLosses: number;
  readonly towRecoveries: number;
  readonly trades: number;
  readonly warps: number;
  /** Simulated game time (sum of clock ticks that actually elapsed). */
  readonly gameSeconds: number;
  readonly contracts: ContractStats;
}

interface SimOutcome {
  readonly seed: string;
  readonly ok: boolean;
  readonly failure: { readonly kind: FailureKind; readonly detail: string } | null;
  readonly steps: number;
  readonly elapsedMs: number;
  readonly finalState: GameState;
  readonly trail: readonly TrailRecord[];
  readonly transitions: readonly StateTransitionLogEntry[];
  readonly stats: SimStats;
}

interface SimOptions {
  readonly seed: string;
  readonly adversity: AdversityProfile;
  readonly maxActions?: number;
  readonly slaMs?: number;
  readonly solver?: (state: GameState) => Decision;
}

// ── Contract ledger (engine verification) ────────────────────────────────────

interface ContractStats {
  readonly accepted: number;
  readonly completed: number;
  readonly expired: number;
  readonly passengersDelivered: number;
  readonly suppliesDelivered: number;
  /** Credits earned minus deposits paid across every contract event. */
  readonly netCredits: number;
  /** Deepest tier ladder reached (distinct distance tiers accepted). */
  readonly tiers: readonly string[];
}

const NO_CONTRACT_STATS: ContractStats = {
  accepted: 0,
  completed: 0,
  expired: 0,
  passengersDelivered: 0,
  suppliesDelivered: 0,
  netCredits: 0,
  tiers: [],
};

function contractIds(state: GameState): ReadonlySet<string> {
  return new Set(state.activeContracts.map((c) => c.id));
}

function addedContracts(before: GameState, after: GameState): ActiveContract[] {
  const had = contractIds(before);
  return after.activeContracts.filter((c) => !had.has(c.id));
}

function removedContracts(before: GameState, after: GameState): ActiveContract[] {
  const has = contractIds(after);
  return before.activeContracts.filter((c) => !has.has(c.id));
}

function structuralContractProblem(state: GameState): string | null {
  const ids = contractIds(state);
  if (state.activeContracts.length > MAX_ACTIVE_CONTRACTS) return 'more than 4 active contracts';
  if (ids.size !== state.activeContracts.length) return 'duplicate active contract ids';
  if (state.activeContracts.some((c) => c.remainingSeconds !== null && !(c.remainingSeconds > 0))) {
    return 'active contract with no time left';
  }
  const stray = Object.keys(state.cargo).find((symbol) => !ELEMENT_BY_SYMBOL.has(symbol));
  return stray ? `non-element cargo "${stray}" (passengers must stay in activeContracts)` : null;
}

function acceptProblem(before: GameState, after: GameState): string | null {
  const [taken] = addedContracts(before, after);
  if (!taken || after.activeContracts.length !== before.activeContracts.length + 1) {
    return 'ACCEPT_CONTRACT must add exactly one contract';
  }
  if (before.credits - after.credits !== taken.depositCredits) {
    return `deposit mismatch: paid ${before.credits - after.credits}, owed ${taken.depositCredits}`;
  }
  const onBoard = before.currentLocationId === taken.originSystemId;
  return onBoard && taken.remainingSeconds === taken.timeLimitSeconds
    ? null
    : 'accepted contract has the wrong origin or a started clock';
}

function completeProblem(before: GameState, after: GameState): string | null {
  const [done] = removedContracts(before, after);
  if (!done || after.activeContracts.length !== before.activeContracts.length - 1) {
    return 'COMPLETE_CONTRACT must remove exactly one contract';
  }
  const payout = done.bidCredits + done.depositCredits;
  if (after.credits - before.credits !== payout) {
    return `payout mismatch: got ${after.credits - before.credits}, expected ${payout}`;
  }
  if (done.destinationSystemId !== before.currentLocationId) return 'delivered off-destination';
  if (done.kind !== 'element_supply') return null;
  const symbol = done.elementSymbol ?? '';
  const spent = (before.cargo[symbol] ?? 0) - (after.cargo[symbol] ?? 0);
  return spent === done.elementQuantity ? null : `supply order took ${spent} ${symbol}`;
}

function clockProblem(before: GameState, after: GameState, deltaSeconds: number): string | null {
  const gone = removedContracts(before, after);
  const expiredIds = new Set(after.recentExpiredContracts.map((n) => n.id));
  const late = gone.find(
    (c) => c.remainingSeconds === null || c.remainingSeconds > deltaSeconds || !expiredIds.has(c.id)
  );
  if (late) return `contract ${late.id} left the board without expiring`;
  const kept = after.activeContracts.find((c) => {
    const old = before.activeContracts.find((b) => b.id === c.id);
    if (!old) return true;
    if (old.remainingSeconds === null || c.remainingSeconds === null) {
      return old.remainingSeconds !== c.remainingSeconds; // untimed contracts never age
    }
    return Math.abs(old.remainingSeconds - deltaSeconds - c.remainingSeconds) > 1e-6;
  });
  if (kept) return `contract ${kept.id} clock drifted`;
  return after.credits === before.credits ? null : 'a clock tick changed credits';
}

/** Per-step audit of every contract mutation; returns the first violated rule, if any. */
function contractLedgerFailure(
  before: GameState,
  after: GameState,
  action: GameAction
): Failure | null {
  const rejected = after === before;
  let problem: string | null = null;
  if (action.type === 'ACCEPT_CONTRACT') {
    problem = rejected
      ? 'engine rejected a contract the solver judged acceptable'
      : acceptProblem(before, after);
  } else if (action.type === 'COMPLETE_CONTRACT') {
    problem = rejected
      ? 'engine rejected a delivery the solver judged complete'
      : completeProblem(before, after);
  } else if (action.type === 'TICK' && !rejected) {
    problem = clockProblem(before, after, action.payload.deltaSeconds);
  }
  problem ??= structuralContractProblem(after);
  return problem ? { kind: 'INVARIANT', detail: `contracts: ${problem}` } : null;
}

function tallyContracts(
  stats: ContractStats,
  before: GameState,
  after: GameState,
  action: GameAction
): ContractStats {
  if (after === before) return stats;
  if (action.type === 'ACCEPT_CONTRACT') {
    const [taken] = addedContracts(before, after);
    return {
      ...stats,
      accepted: stats.accepted + 1,
      netCredits: stats.netCredits + after.credits - before.credits,
      tiers: stats.tiers.includes(taken.distanceTier)
        ? stats.tiers
        : [...stats.tiers, taken.distanceTier],
    };
  }
  if (action.type === 'COMPLETE_CONTRACT') {
    const [done] = removedContracts(before, after);
    const supply = done.kind === 'element_supply';
    return {
      ...stats,
      completed: stats.completed + 1,
      passengersDelivered: stats.passengersDelivered + (supply ? 0 : 1),
      suppliesDelivered: stats.suppliesDelivered + (supply ? 1 : 0),
      netCredits: stats.netCredits + after.credits - before.credits,
    };
  }
  const lapsed = removedContracts(before, after).length;
  return lapsed === 0 ? stats : { ...stats, expired: stats.expired + lapsed };
}

function checkInvariants(state: GameState): string | null {
  const { currentEnergy, maxEnergy, credits } = state;
  if (!Number.isFinite(currentEnergy) || currentEnergy < 0 || currentEnergy > maxEnergy + 1e-9) {
    return `energy out of range: ${currentEnergy}/${maxEnergy}`;
  }
  if (!Number.isInteger(credits) || credits < 0) return `credits invalid: ${credits}`;
  if (state.gamePhase === 'IN_TRANSIT' && state.activeHop === null) return 'IN_TRANSIT without hop';
  const badStack = Object.entries(state.cargo).find(([, qty]) => !(qty > 0));
  return badStack ? `non-positive cargo stack ${badStack[0]}=${badStack[1]}` : null;
}

function isCompleteCodex(state: GameState): boolean {
  const ids = new Set(state.discoveredElementIds);
  const covered = ELEMENTS.every((e) => ids.has(e.atomicNumber));
  return state.gamePhase === 'CODEX_VICTORY' && covered && ids.size === TOTAL_CODEX_ELEMENTS;
}

/** Clock time a record consumed: TICK deltas, except the tick that merely springs an ambush. */
function elapsedGameSeconds(r: TrailRecord): number {
  if (r.action.type !== 'TICK' || r.toPhase === 'PIRATE_ENCOUNTER') return 0;
  return r.action.payload.deltaSeconds;
}

function summarize(trail: readonly TrailRecord[], contracts: ContractStats): SimStats {
  const count = (pred: (r: TrailRecord) => boolean): number => trail.filter(pred).length;
  return {
    pirateEncounters: count((r) => r.toPhase === 'PIRATE_ENCOUNTER'),
    pirateLosses: count((r) => r.toPhase === 'PIRATE_LOSS'),
    towRecoveries: count((r) => r.action.type === 'ACCEPT_TOW_RECOVERY'),
    trades: count((r) => r.action.type === 'EXECUTE_TRADE'),
    warps: count((r) => r.action.type === 'ENGAGE_WARP'),
    gameSeconds: trail.reduce((sum, r) => sum + elapsedGameSeconds(r), 0),
    contracts,
  };
}

interface Failure {
  readonly kind: FailureKind;
  readonly detail: string;
}

function describeError(error: unknown): string {
  return error instanceof Error ? (error.stack ?? error.message) : String(error);
}

/** Runs one seed to completion (or failure). Never throws: failures are returned. */
export function runSimulation(options: SimOptions): SimOutcome {
  const { seed, adversity, maxActions = MAX_ACTIONS, slaMs = SLA_MS } = options;
  const solver = options.solver ?? solveNextActionWithReason;
  const label = `endgame-sim:${seed}`;
  const transitions: StateTransitionLogEntry[] = [];
  const trail: TrailRecord[] = [];
  let steps = 0;
  const logged = withStateTransitionLogging(gameReducer, {
    clock: () => steps,
    onEntry: (entry) => transitions.push(entry),
  });

  console.time(label);
  const startedAt = performance.now();
  let state = deepFreeze(createInitialGameState(seed));
  const world = createWorld(seed, adversity);
  let failure: Failure | null = null;
  let stalls = 0;
  let contracts = NO_CONTRACT_STATS;
  botContractIds.clear();
  lastPick = null;

  while (state.gamePhase !== 'CODEX_VICTORY' && failure === null) {
    if (steps >= maxActions) {
      failure = { kind: 'STEP_CAP', detail: `exceeded ${maxActions} actions without victory` };
      break;
    }
    if (performance.now() - startedAt > slaMs) {
      failure = { kind: 'TIMEOUT', detail: `wall clock exceeded ${slaMs}ms mid-run` };
      break;
    }
    const event = world.next(state);
    let step: Decision;
    try {
      step = event ? { action: event.action, reason: event.note } : solver(state);
    } catch (error) {
      failure = { kind: 'SOLVER_ERROR', detail: describeError(error) };
      break;
    }
    const before = state;
    steps += 1;
    try {
      state = logged(before, step.action);
    } catch (error) {
      trail.push(record(steps, event ? 'world' : 'bot', step, before, before));
      failure = { kind: 'RUNTIME_ERROR', detail: describeError(error) };
      break;
    }
    trail.push(record(steps, event ? 'world' : 'bot', step, before, state));
    stalls = event || state !== before ? 0 : stalls + 1;
    contracts = tallyContracts(contracts, before, state, step.action);
    failure =
      (stalls >= STALL_LIMIT ? stallFailure(step, stalls) : invariantFailure(state)) ??
      contractLedgerFailure(before, state, step.action);
  }

  const elapsedMs = performance.now() - startedAt;
  console.timeEnd(label);
  failure ??= finalVerdict(state, elapsedMs, slaMs);
  return {
    seed,
    ok: failure === null,
    failure,
    steps,
    elapsedMs,
    finalState: state,
    trail,
    transitions,
    stats: summarize(trail, contracts),
  };
}

function record(
  step: number,
  actor: 'bot' | 'world',
  decision: Decision,
  before: GameState,
  after: GameState
): TrailRecord {
  return {
    step,
    actor,
    action: decision.action,
    fromPhase: before.gamePhase,
    toPhase: after.gamePhase,
    locationId: before.currentLocationId,
    note: decision.reason,
  };
}

function stallFailure(step: Decision, stalls: number): Failure {
  return {
    kind: 'STALLED',
    detail: `${stalls} consecutive no-op actions; last: ${step.action.type} (${step.reason})`,
  };
}

function invariantFailure(state: GameState): Failure | null {
  const problem = checkInvariants(state);
  return problem ? { kind: 'INVARIANT', detail: problem } : null;
}

function finalVerdict(state: GameState, elapsedMs: number, slaMs: number): Failure | null {
  if (!isCompleteCodex(state)) {
    const missing = missingElements(state).map((e) => e.symbol);
    return {
      kind: 'INCOMPLETE_CODEX',
      detail: `phase ${state.gamePhase}, ${missing.length} missing: ${missing.join(' ')}`,
    };
  }
  if (elapsedMs >= slaMs) {
    return { kind: 'SLA_EXCEEDED', detail: `${elapsedMs.toFixed(1)}ms ≥ ${slaMs}ms` };
  }
  return null;
}

// ═════════════════════════════════════════════════════════════════════════════
// 4. BLACK-BOX FAILURE DUMP
// ═════════════════════════════════════════════════════════════════════════════

const TAIL_TRANSITIONS = 25;

function formatTrailLine(r: TrailRecord): string {
  const phases = r.fromPhase === r.toPhase ? r.fromPhase : `${r.fromPhase} → ${r.toPhase}`;
  const action = JSON.stringify(r.action);
  return `#${r.step} [${r.actor}] @${r.locationId} ${phases} | ${action} // ${r.note}`;
}

function formatTransition(entry: StateTransitionLogEntry): string {
  const diff = JSON.stringify(entry.stateDiff);
  return `seq ${entry.seq} (step ${entry.timestampMs}) ${entry.action.type}: ${diff}`;
}

/**
 * Complete black-box report for a failed run: header, state deltas of the last
 * transitions, the full action trail (bot + world, with reasons), and a
 * paste-ready replay script. The run is deterministic, so replaying the action
 * list from `createInitialGameState(seed)` reproduces the failure exactly.
 */
export function formatFailureDump(outcome: SimOutcome): string {
  const { seed, failure, finalState, trail, transitions, steps, elapsedMs } = outcome;
  const discovered = finalState.discoveredElementIds.length;
  const actions = JSON.stringify(trail.map((r) => r.action));
  return [
    `=== ENDGAME SIM FAILURE: ${failure?.kind ?? 'UNKNOWN'} (seed ${seed}) ===`,
    failure?.detail ?? '',
    `steps=${steps} elapsed=${elapsedMs.toFixed(1)}ms phase=${finalState.gamePhase}`,
    `location=${finalState.currentLocationId} credits=${finalState.credits} ` +
      `energy=${finalState.currentEnergy.toFixed(2)} codex=${discovered}/${TOTAL_CODEX_ELEMENTS}`,
    '',
    `--- State deltas of the last ${TAIL_TRANSITIONS} logged transitions ---`,
    ...transitions.slice(-TAIL_TRANSITIONS).map(formatTransition),
    '',
    `--- Full action history (${trail.length} actions) ---`,
    ...trail.map(formatTrailLine),
    '',
    '--- Replay (paste into a Vitest case) ---',
    `const actions = ${actions} as GameAction[];`,
    `const final = actions.reduce(gameReducer, createInitialGameState(${JSON.stringify(seed)}));`,
  ].join('\n');
}

function assertOk(outcome: SimOutcome): void {
  if (!outcome.ok) throw new Error(formatFailureDump(outcome));
}

// ═════════════════════════════════════════════════════════════════════════════
// 5. SUITE
// ═════════════════════════════════════════════════════════════════════════════

const CALM: AdversityProfile = { breachRate: 0, unsafeTouchdownRate: 0 };

interface BasketEntry {
  readonly seed: string;
  readonly label: string;
  readonly adversity: AdversityProfile;
}

/**
 * Seeds were chosen by scanning seeds 1–400 for extremes of the generator
 * (unsafe-system count, non-Sol spaceports, Sol lane count, scarcity of minable
 * bodies, jump-depth of the farthest required element) plus the app default.
 */
const BASKET: readonly BasketEntry[] = [
  { seed: 'sol-prime-001', label: 'app default start, no hazards', adversity: CALM },
  {
    seed: '53',
    label: 'high hazard: 25 unsafe systems, one Sol lane, pirate-heavy',
    adversity: { breachRate: 0.5, unsafeTouchdownRate: 0.1 },
  },
  {
    seed: '136',
    label: 'scarce market: Sol is the only spaceport, unsafe touchdowns',
    adversity: { breachRate: 0.3, unsafeTouchdownRate: 0.15 },
  },
  {
    seed: '259',
    label: 'resource-scarce: fewest minable bodies, one Sol lane',
    adversity: { breachRate: 0.5, unsafeTouchdownRate: 0.2 },
  },
  {
    seed: '272',
    label: 'deep sector: farthest element is 14 jumps from Sol',
    adversity: { breachRate: 0.4, unsafeTouchdownRate: 0.05 },
  },
  { seed: '2', label: 'single Sol lane, 9 jumps deep, no hazards', adversity: CALM },
  {
    seed: '89',
    label: 'spaceport-rich: 11 ports, pirates always breach',
    adversity: { breachRate: 1, unsafeTouchdownRate: 0 },
  },
  {
    seed: '361',
    label: 'wide Sol hub, 25 unsafe systems, heavy pirates + unsafe recovery',
    adversity: { breachRate: 0.5, unsafeTouchdownRate: 0.15 },
  },
  {
    seed: '301',
    label: 'high hazard with 9 ports: arbitrage under pressure',
    adversity: { breachRate: 0.5, unsafeTouchdownRate: 0.2 },
  },
  {
    seed: '187',
    label: 'deep + hazardous: 24 unsafe systems, unsafe-recovery heavy',
    adversity: { breachRate: 0.5, unsafeTouchdownRate: 0.25 },
  },
];

const completed: SimOutcome[] = [];

describe('QA-003 endgame playthrough bot', () => {
  test('basket is large enough and has unique seeds', () => {
    expect(BASKET.length).toBeGreaterThanOrEqual(8);
    expect(new Set(BASKET.map((b) => b.seed)).size).toBe(BASKET.length);
  });

  test.each(BASKET)('seed $seed — $label — reaches CODEX_VICTORY', (entry) => {
    const outcome = runSimulation({ seed: entry.seed, adversity: entry.adversity });
    completed.push(outcome);
    assertOk(outcome);

    expect(outcome.finalState.gamePhase).toBe('CODEX_VICTORY');
    expect(outcome.finalState.discoveredElementIds).toHaveLength(TOTAL_CODEX_ELEMENTS);
    expect(outcome.steps).toBeLessThanOrEqual(MAX_ACTIONS);
    expect(outcome.elapsedMs).toBeLessThan(SLA_MS);

    // Core loops (warp + arbitrage) and the hazard branches the profile enables must have run.
    const { pirateEncounters, pirateLosses, towRecoveries, trades, warps } = outcome.stats;
    expect(warps).toBeGreaterThan(0);
    expect(trades).toBeGreaterThan(0);
    // Pirates are seeded onto lanes by the universe; every basket route meets some.
    expect(pirateEncounters).toBeGreaterThan(0);
    // The bot always evades, so a pirate loss only happens when the world breaches.
    expect(pirateLosses > 0).toBe(entry.adversity.breachRate > 0);
    expect(outcome.stats.gameSeconds).toBeGreaterThan(0);
    expect(towRecoveries > 0).toBe(entry.adversity.unsafeTouchdownRate > 0);

    // Contracts were used and fully accounted for: every accepted order was delivered,
    // expired, or is still held at victory.
    const { accepted, completed: delivered, expired } = outcome.stats.contracts;
    // Contracts link two Starports, so a sector whose only Starport is Sol has none to take.
    const starports = Object.values(outcome.finalState.universeNodes).filter((n) => n.hasSpaceport);
    expect(delivered > 0).toBe(starports.length > 1);
    expect(accepted - delivered - expired).toBe(outcome.finalState.activeContracts.length);
  });

  test('across the basket the bot exercises every contract path', () => {
    if (completed.length < BASKET.length) return;
    const sum = (pick: (c: ContractStats) => number): number =>
      completed.reduce((total, o) => total + pick(o.stats.contracts), 0);
    const tiers = new Set(completed.flatMap((o) => o.stats.contracts.tiers));
    expect(sum((c) => c.completed)).toBeGreaterThanOrEqual(40);
    expect(sum((c) => c.passengersDelivered)).toBeGreaterThan(0);
    expect(sum((c) => c.suppliesDelivered)).toBeGreaterThan(0);
    expect(sum((c) => c.expired)).toBeGreaterThan(0);
    expect([...tiers].sort()).toEqual(['epic', 'local', 'mid_range']);
    // Contracts pay: the bot nets positive credits across the basket.
    expect(sum((c) => c.netCredits)).toBeGreaterThan(0);
  });

  test('entire basket finishes inside a single SLA window', () => {
    // Runs after the per-seed cases (declaration order); skipped if they were filtered out.
    if (completed.length < BASKET.length) return;
    const total = completed.reduce((sum, o) => sum + o.elapsedMs, 0);
    const totalSteps = completed.reduce((sum, o) => sum + o.steps, 0);
    const hours = completed.reduce((sum, o) => sum + o.stats.gameSeconds, 0) / 3600;
    console.info(
      `endgame-sim basket: ${totalSteps} actions, ${hours.toFixed(0)} simulated game-hours, ` +
        `${total.toFixed(1)}ms wall clock`
    );
    expect(total).toBeLessThan(SLA_MS);
  });

  test('simulation is deterministic: same seed → identical action trail', () => {
    const entry = BASKET[1];
    const a = runSimulation({ seed: entry.seed, adversity: entry.adversity });
    const b = runSimulation({ seed: entry.seed, adversity: entry.adversity });
    assertOk(a);
    expect(b.trail.map((r) => r.action)).toEqual(a.trail.map((r) => r.action));
  });
});

describe('QA-003 contract mechanics through the harness', () => {
  // Sol must have a Starport neighbor at the start, or its job board is empty until charted.
  const entry = BASKET.find((b) => b.seed === '89') ?? BASKET[0];

  test('an abandoned contract expires: deposit forfeited, slot freed, notice recorded', () => {
    const idle = (s: GameState): Decision => {
      const held = s.activeContracts[0];
      if (s.gamePhase === 'INSTALL_GATE') return solveNextActionWithReason(s);
      if (held && s.gamePhase === 'SPACEPORT_JOB_BOARD') {
        return decide({ type: 'LEAVE_JOB_BOARD' }, 'leave with the order unfilled');
      }
      if (held) return wait((held.remainingSeconds ?? 0) + 5, 'let the contract lapse');
      if (s.gamePhase === 'SPACEPORT_WELCOME') return decide({ type: 'ENTER_JOB_BOARD' }, 'board');
      const affordable = getAvailableContractsForPort(s, s.currentLocationId).filter(
        (offer) => offer.depositCredits <= s.credits && offer.timeLimitSeconds !== null
      );
      const contract = affordable.sort((a, b) => a.depositCredits - b.depositCredits)[0];
      return decide({ type: 'ACCEPT_CONTRACT', payload: { contract } }, 'take the cheapest order');
    };
    const outcome = runSimulation({
      seed: entry.seed,
      adversity: CALM,
      maxActions: 5,
      solver: idle,
    });
    // The ledger audit ran on every step; only the deliberate step cap ends the run.
    expect(outcome.failure?.kind).toBe('STEP_CAP');
    const { accepted, completed: done, expired } = outcome.stats.contracts;
    expect([accepted, done, expired]).toEqual([1, 0, 1]);
    const { finalState } = outcome;
    const notice = finalState.recentExpiredContracts[0];
    expect(finalState.activeContracts).toEqual([]);
    expect(finalState.credits).toBe(100 - notice.depositCredits);
    expect(outcome.stats.contracts.netCredits).toBe(-notice.depositCredits);
  });

  test('the ledger audit flags an engine that mis-pays a delivery', () => {
    const state = createInitialGameState(entry.seed);
    const held: ActiveContract = {
      ...getAvailableContractsForPort(state, 'sol')[0],
      acceptedAtElapsedSeconds: 0,
      remainingSeconds: 600,
    };
    const before = { ...state, activeContracts: [held], gamePhase: 'SPACEPORT_WELCOME' as const };
    const delivered = { ...before, activeContracts: [], credits: before.credits + 1 };
    const action: GameAction = { type: 'COMPLETE_CONTRACT', payload: { contractId: held.id } };
    expect(contractLedgerFailure(before, delivered, action)?.detail).toMatch(/payout mismatch/);
    expect(contractLedgerFailure(before, before, action)?.detail).toMatch(/rejected a delivery/);
  });
});

describe('QA-003 stop-loss and black-box reporting', () => {
  const entry = BASKET[1];

  test('step cap fails immediately and dumps the full trail + state deltas', () => {
    const outcome = runSimulation({ seed: entry.seed, adversity: entry.adversity, maxActions: 40 });
    expect(outcome.ok).toBe(false);
    expect(outcome.failure?.kind).toBe('STEP_CAP');
    expect(outcome.steps).toBe(40);
    const dump = formatFailureDump(outcome);
    expect(dump).toContain('ENDGAME SIM FAILURE: STEP_CAP (seed 53)');
    expect(dump).toContain('Full action history (40 actions)');
    expect(dump).toContain('"type":"COMPLETE_INSTALL"');
    expect(dump).toContain('State deltas of the last');
    expect(dump).toContain('createInitialGameState("53")');
    expect(() => assertOk(outcome)).toThrow(/ENDGAME SIM FAILURE: STEP_CAP/);
  });

  test('a solver that only submits rejected actions is caught as STALLED', () => {
    const outcome = runSimulation({
      seed: entry.seed,
      adversity: CALM,
      // CANCEL_HOP with no active hop returns the same state reference: a no-op.
      solver: (s) =>
        s.gamePhase === 'INSTALL_GATE'
          ? solveNextActionWithReason(s)
          : decide({ type: 'CANCEL_HOP' }, 'rejected: no active hop'),
    });
    expect(outcome.failure?.kind).toBe('STALLED');
    expect(outcome.steps).toBeLessThan(10);
    expect(formatFailureDump(outcome)).toContain('consecutive no-op actions');
  });

  test('solver exceptions surface as SOLVER_ERROR with context', () => {
    const outcome = runSimulation({
      seed: entry.seed,
      adversity: CALM,
      solver: () => {
        throw new Error('boom');
      },
    });
    expect(outcome.failure?.kind).toBe('SOLVER_ERROR');
    expect(formatFailureDump(outcome)).toContain('boom');
  });

  test('exceeding the SLA is a hard failure', () => {
    const outcome = runSimulation({ seed: entry.seed, adversity: entry.adversity, slaMs: 0 });
    expect(outcome.ok).toBe(false);
    expect(['TIMEOUT', 'SLA_EXCEEDED']).toContain(outcome.failure?.kind);
  });
});
