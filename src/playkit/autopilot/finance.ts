// The finance leg shared by the solver and the advisor objective: sellable cargo and
// when selling it outranks chasing the next element.
import { lookup } from '@/lib/records';

import { runwayHours } from '@/engine/financials';
import type { GameState } from '@/engine/gameStateMachine.types';
import { marketAt } from '@/engine/portMarkets';
import { reservedUnits } from './contractRules';
import { sortedBy } from './order';
import { elementOf } from './scoring';

export interface SellableStack {
  readonly symbol: string;
  readonly quantity: number;
  readonly baselineValue: number;
}

export const FINANCE_RUNWAY_HOURS = 10;
export const FINANCE_DESPERATE_RUNWAY_HOURS = 2;
export const FINANCE_TRAVEL_MIN_VALUE_CR = 100;
export const FINANCE_OPPORTUNISTIC_VALUE_CR = 200;

/** Held cargo beyond contract reservations, biggest baseline value first (ties by symbol). */
export function sellableCargo(state: GameState): SellableStack[] {
  const stacks = Object.entries(state.cargo).flatMap(([symbol, held]): SellableStack[] => {
    const quantity = held - reservedUnits(state, symbol);
    return quantity > 0
      ? [{ symbol, quantity, baselineValue: elementOf(symbol).baselineValue }]
      : [];
  });
  return sortedBy(
    stacks,
    (a, b) =>
      b.quantity * b.baselineValue - a.quantity * a.baselineValue ||
      (a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0)
  );
}

export function stacksValue(stacks: readonly SellableStack[]): number {
  return stacks.reduce((sum, stack) => sum + stack.quantity * stack.baselineValue, 0);
}

export function sellableValue(state: GameState): number {
  return stacksValue(sellableCargo(state));
}

export function hasPortHere(state: GameState): boolean {
  return lookup(state.universeNodes, state.currentLocationId)?.hasSpaceport ?? false;
}

// Cheap gate checked before scanning the hold on every advisor call.
export function financeGateOpen(state: GameState): boolean {
  return runwayHours(state) <= FINANCE_RUNWAY_HOURS || hasPortHere(state);
}

// A port trip needs a stack worth FINANCE_TRAVEL_MIN_VALUE_CR, unless the runway is
// desperate; at a port itself, selling early is free.
export function financeDueForValue(state: GameState, value: number): boolean {
  if (value <= 0) return false;
  const runway = runwayHours(state);
  if (hasPortHere(state)) {
    return runway <= FINANCE_RUNWAY_HOURS || value >= FINANCE_OPPORTUNISTIC_VALUE_CR;
  }
  if (runway > FINANCE_RUNWAY_HOURS) return false;
  return value >= FINANCE_TRAVEL_MIN_VALUE_CR || runway <= FINANCE_DESPERATE_RUNWAY_HOURS;
}

export function financeSellDue(state: GameState): boolean {
  return financeGateOpen(state) && financeDueForValue(state, sellableValue(state));
}

/** The held stacks a port lists: the only ones it will buy. */
export function stacksListedAt(
  state: GameState,
  systemId: string,
  stacks: readonly SellableStack[]
): SellableStack[] {
  const { prices } = marketAt(state.portMarkets, systemId);
  return stacks.filter((stack) => stack.symbol in prices);
}

/** The nearest revealed port, other than here, that lists at least one of the held symbols. */
export function nearestKnownPort(
  state: GameState,
  dist: ReadonlyMap<string, number>,
  heldSymbols: readonly string[]
): string | null {
  let best: { id: string; cost: number } | null = null;
  for (const node of Object.values(state.universeNodes)) {
    if (!node.hasSpaceport || node.id === state.currentLocationId) continue;
    if (!state.revealedNodeIds.includes(node.id)) continue;
    const { prices } = marketAt(state.portMarkets, node.id);
    if (!heldSymbols.some((symbol) => symbol in prices)) continue;
    const cost = dist.get(node.id);
    if (cost === undefined) continue;
    if (best === null || cost < best.cost || (cost === best.cost && node.id < best.id)) {
      best = { id: node.id, cost };
    }
  }
  return best?.id ?? null;
}
