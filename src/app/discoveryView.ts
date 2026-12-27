import type { GameState } from '@/engine/gameStateMachine.types';
import { TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { getElementBySymbol } from '@/lib/game';
import { periodicPosition, rowNeighbours } from '@/lib/periodicPosition';
import type { RevealCardProps } from '@/components/elements/RevealCard';

/** What the reveal card shows for the pending discovery, or null when there is nothing to reveal. */
export function buildRevealView(state: GameState): RevealCardProps | null {
  const found = state.lastDiscovery;
  const element = found ? getElementBySymbol(found.symbol) : undefined;
  if (!found || !element) return null;
  const owned = new Set(state.discoveredElementIds);
  return {
    element,
    ...periodicPosition(element.atomicNumber),
    discoveredCount: state.discoveredElementIds.length,
    totalCount: TOTAL_CODEX_ELEMENTS,
    neighbours: rowNeighbours(element.atomicNumber).map((e) => ({
      symbol: e.symbol,
      atomicNumber: e.atomicNumber,
      discovered: owned.has(e.atomicNumber),
    })),
  };
}
