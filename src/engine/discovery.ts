/** First-discovery bookkeeping shared by mining and market buys (pure). */
import type { DiscoveryRecord, DiscoverySource, GameState } from './gameStateMachine.types';

/**
 * Add `atomicNumber` to the Codex. Only a first discovery sets `lastDiscovery`; a repeat leaves
 * the state untouched. There is no timestamp: it would make mining depend on tick size.
 * No rule may depend on `lastDiscovery` being null, because the headless bot never
 * acknowledges it and a later discovery simply overwrites it.
 */
export function recordDiscovery(
  state: GameState,
  symbol: string,
  atomicNumber: number,
  source: DiscoverySource
): GameState {
  if (state.discoveredElementIds.includes(atomicNumber)) return state;
  const lastDiscovery: DiscoveryRecord = { symbol, atomicNumber, source };
  return {
    ...state,
    discoveredElementIds: [...state.discoveredElementIds, atomicNumber],
    lastDiscovery,
  };
}

/** Clear the reveal; the Codex itself is unaffected. */
export function acknowledgeDiscovery(state: GameState): GameState {
  return state.lastDiscovery ? { ...state, lastDiscovery: null } : state;
}
