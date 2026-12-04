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
 *  - A mining "sweep" is one `ADVANCE_MINING` carrying N units (the UI emits
 *    1 unit per cycle; cycle duration is a UI concern and is not simulated).
 *  - Pirate ambushes are fired by the world via `TRIGGER_PIRATE_AMBUSH` (the
 *    app never dispatches it yet); the optimal response is `EVADE_PULSE`.
 *  - Unsafe landings are never chosen by the bot. The world can force one
 *    (`ADVANCE_LANDING` with `safety: 'Unsafe'`) to exercise tow recovery.
 */
import { describe, expect, test } from 'vitest';
import {
  createInitialGameState,
  gameReducer,
  type GameAction,
  type GamePhase,
  type GameState,
} from '@/engine/gameStateMachine';
import type { CelestialBody } from '@/engine/gameStateMachine.types';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { createScopedRng } from '@/engine/codexNaming';
import { GAME_CONSTANTS, TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import {
  DISCOVERY_CONSTANTS,
  getEdgeTravelMetrics,
  getKnownUniverseSubgraph,
} from '@/engine/starMapDiscovery';
import { withStateTransitionLogging, type StateTransitionLogEntry } from '@/engine/stateLogger';
import { ELEMENTS, type ElementRarity, type PeriodicElement } from '@/lib/elements';
import { cycleDurationForRarity } from '@/lib/game';
import { getPortMarket, type PortMarket } from '@/lib/market';
import { deepFreeze } from '@/test/deepFreeze';

// ── Budgets & tunables ───────────────────────────────────────────────────────

const MAX_ACTIONS = 10_000;
const SLA_MS = 2_000;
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
/** Pirates take this fraction of the single most valuable cargo stack. */
const PIRATE_TOLL_FRACTION = 0.5;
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
    .filter(([, qty]) => qty > 0)
    .map(([symbol, qty]) => ({ element: elementOf(symbol), qty }))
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
  return Boolean(node?.hasSpaceport) && planTrades(state, state.currentLocationId).length > 0;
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
    if (best === null) best = id;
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
  const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds
  );
  return { nodes: knownNodes, table: shortestPaths(knownEdges, state.currentLocationId) };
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
 * (1) the revealed system with the best undiscovered-element payoff,
 * (2) once the current system is scanned, the nearest unscanned frontier,
 * (3) otherwise null — the caller scans in place.
 */
function chooseDestination(state: GameState): string[] | null {
  const map = knownMap(state);
  const target =
    bestHintTarget(state, map) ?? (isScannedHere(state) ? nearestUnscanned(state, map) : null);
  return target === null ? null : pathTo(map.table, state.currentLocationId, target);
}

function legMetrics(state: GameState, fromId: string, toId: string) {
  const edge = state.universeEdges.find(
    (e) =>
      (e.sourceId === fromId && e.targetId === toId) ||
      (e.sourceId === toId && e.targetId === fromId)
  );
  if (!edge) throw new Error(`No hyperlane ${fromId} ↔ ${toId}`);
  return getEdgeTravelMetrics(edge.distanceLY);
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

function mineAction(state: GameState, symbol: string, units: number, reason: string): Decision {
  if (state.miningElement !== symbol) {
    return decide({ type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: symbol } }, reason);
  }
  const payload = { elementSymbol: symbol, units, atomicNumber: elementOf(symbol).atomicNumber };
  return decide({ type: 'ADVANCE_MINING', payload }, reason);
}

/** Highest credits-per-second element on the body (cycle time from the rarity tier). */
function bestSweepSymbol(body: CelestialBody): string {
  const rate = (symbol: string): number => {
    const e = elementOf(symbol);
    return e.baselineValue / cycleDurationForRarity(e.rarity);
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
    return mineAction(state, bestSweepSymbol(body), units, 'surplus sweep for arbitrage');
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

/** The world's toll: half of the most valuable stack (empty hold → engine energy penalty). */
function pirateToll(cargo: Readonly<Record<string, number>>): Record<string, number> {
  const stacks = Object.entries(cargo).filter(([, qty]) => qty > 0);
  if (stacks.length === 0) return {};
  const value = ([symbol, qty]: [string, number]): number => elementOf(symbol).baselineValue * qty;
  const [symbol, qty] = stacks.reduce((a, b) => (value(b) > value(a) ? b : a));
  return { [symbol]: Math.max(1, Math.floor(qty * PIRATE_TOLL_FRACTION)) };
}

function decideTransit(state: GameState): Decision {
  const hop = state.activeHop;
  if (!hop) throw new Error('SOLVER_STUCK: IN_TRANSIT without an activeHop');
  return wait(hop.remainingSeconds, `transit ${hop.fromNodeId} → ${hop.toNodeId}`);
}

function decidePirateLoss(state: GameState): Decision {
  const stolenCargo = pirateToll(state.cargo);
  const destinationHasSpaceport = Boolean(
    state.universeNodes[state.currentLocationId]?.hasSpaceport
  );
  const payload = { stolenCargo, destinationHasSpaceport };
  return decide({ type: 'ACKNOWLEDGE_PIRATE_LOSS', payload }, 'pay toll, resume transit');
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
  IN_TRANSIT: decideTransit,
  // Optimal survival: pulse-evade immediately (keeps cargo, costs nothing).
  PIRATE_ENCOUNTER: () => decide({ type: 'EVADE_PULSE', payload: { evaded: true } }, 'evade'),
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
  /** Chance a warp hop (from a non-Sol origin) is ambushed; ×1.5 into Unsafe systems. */
  readonly ambushRate: number;
  /** Chance an ambush breaches before the pulse lands (→ PIRATE_LOSS). */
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

const UNSAFE_AMBUSH_MULTIPLIER = 1.5;

function ambushChance(state: GameState, base: number): number {
  const toNode = state.activeHop ? state.universeNodes[state.activeHop.toNodeId] : undefined;
  return Math.min(1, toNode?.safety === 'Unsafe' ? base * UNSAFE_AMBUSH_MULTIPLIER : base);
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
      if (state.gamePhase === 'IN_TRANSIT' && !state.ambushTriggeredThisLeg) {
        const { hit, draw } = roll(ambushChance(state, profile.ambushRate));
        return hit ? event({ type: 'TRIGGER_PIRATE_AMBUSH' }, draw, 'pirate ambush') : null;
      }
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

function summarize(trail: readonly TrailRecord[]): SimStats {
  const count = (pred: (r: TrailRecord) => boolean): number => trail.filter(pred).length;
  return {
    pirateEncounters: count((r) => r.toPhase === 'PIRATE_ENCOUNTER'),
    pirateLosses: count((r) => r.toPhase === 'PIRATE_LOSS'),
    towRecoveries: count((r) => r.action.type === 'ACCEPT_TOW_RECOVERY'),
    trades: count((r) => r.action.type === 'EXECUTE_TRADE'),
    warps: count((r) => r.action.type === 'ENGAGE_WARP'),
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
    failure = stalls >= STALL_LIMIT ? stallFailure(step, stalls) : invariantFailure(state);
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
    stats: summarize(trail),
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

const CALM: AdversityProfile = { ambushRate: 0, breachRate: 0, unsafeTouchdownRate: 0 };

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
    adversity: { ambushRate: 0.6, breachRate: 0.5, unsafeTouchdownRate: 0.1 },
  },
  {
    seed: '136',
    label: 'scarce market: Sol is the only spaceport, unsafe touchdowns',
    adversity: { ambushRate: 0.1, breachRate: 0.3, unsafeTouchdownRate: 0.15 },
  },
  {
    seed: '259',
    label: 'resource-scarce: fewest minable bodies, one Sol lane',
    adversity: { ambushRate: 0.3, breachRate: 0.5, unsafeTouchdownRate: 0.1 },
  },
  {
    seed: '272',
    label: 'deep sector: farthest element is 14 jumps from Sol',
    adversity: { ambushRate: 0.2, breachRate: 0.4, unsafeTouchdownRate: 0.05 },
  },
  { seed: '2', label: 'single Sol lane, 9 jumps deep, no hazards', adversity: CALM },
  {
    seed: '89',
    label: 'spaceport-rich: 11 ports, pirates always breach',
    adversity: { ambushRate: 0.3, breachRate: 1, unsafeTouchdownRate: 0 },
  },
  {
    seed: '361',
    label: 'wide Sol hub, 25 unsafe systems, heavy pirates + unsafe recovery',
    adversity: { ambushRate: 0.6, breachRate: 0.5, unsafeTouchdownRate: 0.15 },
  },
  {
    seed: '301',
    label: 'high hazard with 9 ports: arbitrage under pressure',
    adversity: { ambushRate: 0.4, breachRate: 0.5, unsafeTouchdownRate: 0.2 },
  },
  {
    seed: '187',
    label: 'deep + hazardous: 24 unsafe systems, unsafe-recovery heavy',
    adversity: { ambushRate: 0.3, breachRate: 0.5, unsafeTouchdownRate: 0.25 },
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
    expect(pirateEncounters > 0).toBe(entry.adversity.ambushRate > 0);
    if (entry.adversity.breachRate > 0) expect(pirateLosses).toBeGreaterThan(0);
    expect(towRecoveries > 0).toBe(entry.adversity.unsafeTouchdownRate > 0);
  });

  test('entire basket finishes inside a single 2s SLA window', () => {
    // Runs after the per-seed cases (declaration order); skipped if they were filtered out.
    if (completed.length < BASKET.length) return;
    const total = completed.reduce((sum, o) => sum + o.elapsedMs, 0);
    const totalSteps = completed.reduce((sum, o) => sum + o.steps, 0);
    console.info(`endgame-sim basket: ${totalSteps} actions in ${total.toFixed(1)}ms`);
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
