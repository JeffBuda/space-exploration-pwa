import type { ActiveContract, ContractListing, GameState } from '@/engine/gameStateMachine.types';
import { nearestStop } from './graph';
import type { PathTable, TourStop } from './types';

export const UNTIMED = Number.MAX_SAFE_INTEGER;

export function reservedUnits(state: GameState, symbol: string): number {
  return state.activeContracts
    .filter((c) => c.kind === 'element_supply' && c.elementSymbol === symbol)
    .reduce((sum, c) => sum + (c.elementQuantity ?? 0), 0);
}

export function cargoCovers(state: GameState, listing: ContractListing): boolean {
  if (listing.kind !== 'element_supply') return true;
  const symbol = listing.elementSymbol ?? '';
  const free = (state.cargo[symbol] ?? 0) - reservedUnits(state, symbol);
  return free >= (listing.elementQuantity ?? 0);
}

/** An active contract the player can still deliver: time left and, for supply orders, the cargo. */
export function isPursuable(state: GameState, contract: ActiveContract): boolean {
  if (contract.remainingSeconds !== null && contract.remainingSeconds <= 0) return false;
  if (contract.kind !== 'element_supply') return true;
  return (state.cargo[contract.elementSymbol ?? ''] ?? 0) >= (contract.elementQuantity ?? 0);
}

export function pursuableStops(state: GameState): TourStop[] {
  return state.activeContracts
    .filter((c) => isPursuable(state, c))
    .map((c) => ({ id: c.destinationSystemId, deadline: c.remainingSeconds ?? UNTIMED }));
}

/** Nearest system (by energy) holding a deliverable active contract, or null. */
export function contractGoal(state: GameState, table: PathTable): string | null {
  const here = state.currentLocationId;
  const stops = pursuableStops(state).filter((s) => s.id !== here);
  const reachable = stops.filter((s) => table.dist.has(s.id));
  return reachable.length === 0 ? null : nearestStop(table, reachable).id;
}
