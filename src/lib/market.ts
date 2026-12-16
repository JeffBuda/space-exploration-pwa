/**
 * Deterministic port market pricing.
 *
 * A spaceport quotes only its own seeded subset of the Periodic Table (see
 * `marketSubsets.ts`), and every quote is deterministic from `originalSeed` +
 * the port id, so the same port always shows the same prices. Engine-free: no
 * React, DOM, Date or Math.random.
 *
 * Pricing rules:
 *  - Bid within [0.70x, 1.40x] of base value, whole-integer CR.
 *  - Ask within [1.10x, 1.80x] of base value, whole-integer CR.
 *  - Ask strictly greater than bid at every port.
 *  - Demand drives the bid: strong demand pays haulers more. Supply drives the
 *    ask: elements mined in the port's own system are cheap to buy there and in
 *    weak demand, so the best margins sit between ports.
 */

import { createScopedRng } from '@/engine/codexNaming';
import type { StarNode } from '@/engine/mapTypes';
import { ELEMENTS, type PeriodicElement } from './elements';
import { planPortElements, type PortElementPlan } from './marketSubsets';

export interface PortPrice extends PeriodicElement {
  /** Port bid price (what the port pays to buy the element from the ship). */
  bid: number;
  /** Port ask price (what the port charges to sell the element to the ship). */
  ask: number;
}

export interface PortMarket {
  systemId: string;
  /** Only the elements this port trades, keyed by symbol. */
  prices: Readonly<Record<string, PortPrice>>;
}

/** The slice of the universe a market depends on; `GameState` satisfies it. */
export interface MarketWorld {
  readonly originalSeed: string;
  readonly universeNodes: Readonly<Record<string, StarNode>>;
}

const BID_MIN_MULTIPLIER = 0.7;
const BID_SPAN = 0.7;
const ASK_MIN_MULTIPLIER = 1.1;
const ASK_SPAN = 0.7;
const ASK_MAX_MULTIPLIER = 1.8;
/** Weak demand ceiling for elements the port mines itself. */
const LOCAL_DEMAND_CAP = 0.6;
/** Supply floor / span for locally mined elements (cheap asks). */
const LOCAL_SUPPLY_FLOOR = 0.5;
const REMOTE_SUPPLY_SPAN = 0.75;

function quoteElement(
  originalSeed: string,
  portId: string,
  element: PeriodicElement,
  local: boolean
): PortPrice {
  const rng = createScopedRng(`${originalSeed}::market-price::${portId}::${element.symbol}`);
  const demand = local ? rng() * LOCAL_DEMAND_CAP : rng();
  const supply = local
    ? LOCAL_SUPPLY_FLOOR + rng() * (1 - LOCAL_SUPPLY_FLOOR)
    : rng() * REMOTE_SUPPLY_SPAN;
  const base = element.baselineValue;
  const bid = Math.floor(base * (BID_MIN_MULTIPLIER + demand * BID_SPAN));
  const rawAsk = Math.floor(base * (ASK_MIN_MULTIPLIER + (1 - supply) * ASK_SPAN));
  const ask = Math.min(Math.max(rawAsk, bid + 1), Math.floor(base * ASK_MAX_MULTIPLIER));
  return { ...element, bid, ask };
}

function buildMarket(originalSeed: string, portId: string, plan: PortElementPlan): PortMarket {
  const listed = new Set(plan.atomicNumbers);
  const prices = Object.fromEntries(
    ELEMENTS.filter((el) => listed.has(el.atomicNumber)).map((el) => [
      el.symbol,
      quoteElement(originalSeed, portId, el, plan.localSymbols.has(el.symbol)),
    ])
  );
  return { systemId: portId, prices };
}

type WorldMarkets = ReadonlyMap<string, PortMarket>;

const MAX_CACHED_WORLDS = 16;
const byNodes = new WeakMap<object, Map<string, WorldMarkets>>();
const byKey = new Map<string, WorldMarkets>();

function worldKey(world: MarketWorld, ports: readonly StarNode[]): string {
  return `${world.originalSeed}|${ports.map((p) => `${p.id}:${p.resourceHints.join(',')}`).join(';')}`;
}

function computeWorldMarkets(world: MarketWorld): WorldMarkets {
  const ports = Object.values(world.universeNodes).filter((node) => node.hasSpaceport);
  const key = worldKey(world, ports);
  const cached = byKey.get(key);
  if (cached) return cached;
  const plans = planPortElements(world.originalSeed, ports);
  const markets = new Map(
    [...plans].map(([id, plan]) => [id, buildMarket(world.originalSeed, id, plan)] as const)
  );
  if (byKey.size >= MAX_CACHED_WORLDS) byKey.clear();
  byKey.set(key, markets);
  return markets;
}

function worldMarkets(world: MarketWorld): WorldMarkets {
  const perSeed = byNodes.get(world.universeNodes) ?? new Map<string, WorldMarkets>();
  byNodes.set(world.universeNodes, perSeed);
  const cached = perSeed.get(world.originalSeed);
  if (cached) return cached;
  const markets = computeWorldMarkets(world);
  perSeed.set(world.originalSeed, markets);
  return markets;
}

/**
 * The bid/ask market of one system. A system without a spaceport quotes nothing.
 * Across a generated universe every element 1..118 is listed at 1+ port.
 */
export function getPortMarket(world: MarketWorld, systemId: string): PortMarket {
  return worldMarkets(world).get(systemId) ?? { systemId, prices: {} };
}

/** Ids of every spaceport that quotes `symbol`, in id order. */
export function getPortsTrading(world: MarketWorld, symbol: string): readonly string[] {
  return [...worldMarkets(world)]
    .filter(([, market]) => symbol in market.prices)
    .map(([id]) => id)
    .sort();
}
