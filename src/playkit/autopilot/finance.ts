// The finance leg shared by the solver and the advisor objective: sellable cargo and
// when selling it outranks chasing the next element.
import { lookup } from '@/lib/records';

import { runwayHours } from '@/engine/financials';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getPortMarket } from '@/lib/market';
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

/** The sellable stacks a port actually trades: it buys nothing else from the hold. */
export function sellableCargoAt(state: GameState, portId: string): SellableStack[] {
  const listed = getPortMarket(state, portId).prices;
  return sellableCargo(state).filter((stack) => stack.symbol in listed);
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
export function financeDueForValue(
  state: GameState,
  value: number,
  atPort = hasPortHere(state)
): boolean {
  if (value <= 0) return false;
  const runway = runwayHours(state);
  if (atPort) {
    return runway <= FINANCE_RUNWAY_HOURS || value >= FINANCE_OPPORTUNISTIC_VALUE_CR;
  }
  if (runway > FINANCE_RUNWAY_HOURS) return false;
  return value >= FINANCE_TRAVEL_MIN_VALUE_CR || runway <= FINANCE_DESPERATE_RUNWAY_HOURS;
}

/** Whether selling to `portId` is worth the trip (or, when docked there, the time). */
function saleDueAt(
  state: GameState,
  portId: string,
  atPort: boolean,
  stacks: readonly SellableStack[] = sellableCargo(state)
): boolean {
  const listed = getPortMarket(state, portId).prices;
  const value = stacksValue(stacks.filter((stack) => stack.symbol in listed));
  return financeDueForValue(state, value, atPort);
}

export function financeSellDue(state: GameState): boolean {
  if (!financeGateOpen(state)) return false;
  if (hasPortHere(state)) return saleDueAt(state, state.currentLocationId, true);
  const stacks = sellableCargo(state);
  return nearestKnownPort(state, null, (id) => saleDueAt(state, id, false, stacks)) !== null;
}

/** The nearest other revealed port whose market buys enough of the hold to be worth the trip. */
export function financePortGoal(
  state: GameState,
  dist: ReadonlyMap<string, number>
): string | null {
  if (!financeGateOpen(state)) return null;
  const stacks = sellableCargo(state);
  if (stacks.length === 0) return null;
  return nearestKnownPort(state, dist, (id) => saleDueAt(state, id, false, stacks));
}

/** The nearest revealed port other than here; `accepts` narrows it, `dist` null ignores reachability. */
export function nearestKnownPort(
  state: GameState,
  dist: ReadonlyMap<string, number> | null,
  accepts: (portId: string) => boolean = () => true
): string | null {
  let best: { id: string; cost: number } | null = null;
  for (const node of Object.values(state.universeNodes)) {
    if (!node.hasSpaceport || node.id === state.currentLocationId) continue;
    if (!state.revealedNodeIds.includes(node.id) || !accepts(node.id)) continue;
    const cost = dist === null ? 0 : dist.get(node.id);
    if (cost === undefined) continue;
    if (best === null || cost < best.cost || (cost === best.cost && node.id < best.id)) {
      best = { id: node.id, cost };
    }
  }
  return best?.id ?? null;
}
