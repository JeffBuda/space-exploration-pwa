import { lookup } from '@/lib/records';
import { sortedBy } from './order';

import type { GameAction } from '@/engine/gameStateMachine';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import type { PeriodicElement } from '@/lib/elements';
import type { PortMarket } from '@/engine/portMarket.types';
import { marketAt } from '@/engine/portMarkets';
import { financeSellDue, sellableCargo } from './finance';
import { elementOf, HIGH_TIER, missingElements } from './scoring';

export type TradeAction = Extract<GameAction, { type: 'EXECUTE_TRADE' }>;

/** Bot-side inventory limit: surplus mining stops once the hold reaches this. */
export const HOLD_LIMIT_UNITS = 40;
export const SURPLUS_SWEEP_UNITS = 10;
/** Highest ask multiplier a port can charge (see `engine/portMarkets.ts`). */
const MAX_ASK_MULTIPLIER = 1.8;

export function cargoUnits(state: GameState): number {
  return Object.values(state.cargo).reduce((sum, qty) => sum + qty, 0);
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

/** Sells only what the port lists; anything else must be carried to another Spaceport. */
function planSells(state: GameState, market: PortMarket): TradeAction[] {
  const held = sellableCargo(state)
    .filter(({ symbol }) => symbol in market.prices)
    .map(({ symbol, quantity }) => ({ element: elementOf(symbol), qty: quantity }));
  return sortedBy(
    held,
    (a, b) => market.prices[b.element.symbol].bid - market.prices[a.element.symbol].bid
  ).map(({ element, qty }) => tradeAction('SELL', element, qty, market.prices[element.symbol].bid));
}

/** Buys only the missing high-tier elements this port lists. */
function planBuys(state: GameState, market: PortMarket, credits: number): TradeAction[] {
  const wanted = sortedBy(
    missingElements(state).filter((e) => HIGH_TIER.has(e.rarity) && e.symbol in market.prices),
    (a, b) => market.prices[a.symbol].ask - market.prices[b.symbol].ask
  );
  let buys: TradeAction[] = [];
  let budget = credits;
  for (const element of wanted) {
    const ask = market.prices[element.symbol].ask;
    if (ask > budget) continue;
    buys = [...buys, tradeAction('BUY', element, 1, ask)];
    budget -= ask;
  }
  return buys;
}

/**
 * Arbitrage plan for a port: sell the whole hold (highest bid first), then buy every affordable
 * missing high-tier element, cheapest ask first. Common elements are mined instead. The plan is
 * only worth running when it buys something, when the hold is full and must be cleared, or when
 * credits are the binding constraint and the hold must be turned into runway.
 */
export function planTrades(state: GameState, systemId: string): TradeAction[] {
  const market = marketAt(state.portMarkets, systemId);
  const sells = planSells(state, market);
  const proceeds = sells.reduce(
    (sum, t) => sum + Math.floor(t.payload.price * t.payload.quantity),
    0
  );
  const buys = planBuys(state, market, state.credits + proceeds);
  const holdFull = cargoUnits(state) >= HOLD_LIMIT_UNITS;
  return buys.length > 0 || holdFull || financeSellDue(state) ? [...sells, ...buys] : [];
}

export function canTradeHere(state: GameState): boolean {
  const node = lookup(state.universeNodes, state.currentLocationId);
  return (node?.hasSpaceport ?? false) && planTrades(state, state.currentLocationId).length > 0;
}

/** Whether extra (non-discovery) mining could still pay for a missing high-tier element. */
function surplusWanted(state: GameState): boolean {
  const highTier = missingElements(state).filter((e) => HIGH_TIER.has(e.rarity));
  if (highTier.length === 0) return false;
  const cheapest = Math.min(...highTier.map((e) => e.baselineValue));
  return state.credits < cheapest * MAX_ASK_MULTIPLIER;
}

export function sweepWanted(state: GameState, body: CelestialBody): boolean {
  return (
    surplusWanted(state) && cargoUnits(state) < HOLD_LIMIT_UNITS && body.minableElements.length > 0
  );
}
