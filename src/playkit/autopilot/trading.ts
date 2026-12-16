import { lookup } from '@/lib/records';
import { sortedBy } from './order';

import type { GameAction } from '@/engine/gameStateMachine';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import type { PeriodicElement } from '@/lib/elements';
import type { PortMarket } from '@/lib/market';
import { financeSellDue, sellableCargo } from './finance';
import { marketFor, type AutopilotMemory } from './memory';
import { elementOf, HIGH_TIER, missingElements } from './scoring';

export type TradeAction = Extract<GameAction, { type: 'EXECUTE_TRADE' }>;

/** Bot-side inventory limit: surplus mining stops once the hold reaches this. */
export const HOLD_LIMIT_UNITS = 40;
export const SURPLUS_SWEEP_UNITS = 10;
/** Highest ask multiplier the market can charge (see `lib/market.ts`). */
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

function planSells(state: GameState, market: PortMarket): TradeAction[] {
  const held = sellableCargo(state).flatMap(({ symbol, quantity }) => {
    const quote = lookup(market.prices, symbol);
    return quote ? [{ element: elementOf(symbol), qty: quantity, bid: quote.bid }] : [];
  });
  return sortedBy(held, (a, b) => b.bid - a.bid).map(({ element, qty, bid }) =>
    tradeAction('SELL', element, qty, bid)
  );
}

function planBuys(state: GameState, market: PortMarket, credits: number): TradeAction[] {
  const wanted = sortedBy(
    missingElements(state).flatMap((element) => {
      const quote = lookup(market.prices, element.symbol);
      return HIGH_TIER.has(element.rarity) && quote ? [{ element, ask: quote.ask }] : [];
    }),
    (a, b) => a.ask - b.ask
  );
  let buys: TradeAction[] = [];
  let budget = credits;
  for (const { element, ask } of wanted) {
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
export function planTrades(
  state: GameState,
  systemId: string,
  memory: AutopilotMemory
): TradeAction[] {
  const market = marketFor(state, systemId, memory);
  const sells = planSells(state, market);
  const proceeds = sells.reduce(
    (sum, t) => sum + Math.floor(t.payload.price * t.payload.quantity),
    0
  );
  const buys = planBuys(state, market, state.credits + proceeds);
  const holdFull = cargoUnits(state) >= HOLD_LIMIT_UNITS;
  return buys.length > 0 || holdFull || financeSellDue(state) ? [...sells, ...buys] : [];
}

export function canTradeHere(state: GameState, memory: AutopilotMemory): boolean {
  const node = lookup(state.universeNodes, state.currentLocationId);
  return (
    (node?.hasSpaceport ?? false) && planTrades(state, state.currentLocationId, memory).length > 0
  );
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
