import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import { TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { getElementBySymbol } from '@/lib/game';
import { periodicPosition, rowNeighbours } from '@/lib/periodicPosition';
import { formatEnergyNeeded } from '@/lib/hudFormat';
import { rankDestinations } from '@/playkit/autopilot/advisor';
import type { RevealCardProps } from '@/components/elements/RevealCard';

/** "Next hint: Au at Compton · 4 EN", or null when no revealed system hints at anything new. */
export function nextHintLine(state: GameState): string | null {
  const best = rankDestinations(state, 1).at(0);
  const symbol = best?.newSymbols.at(0);
  if (!best || !symbol) return null;
  const system = lookup(state.universeNodes, best.nodeId)?.name ?? best.nodeId;
  return `Next hint: ${symbol} at ${system} · ${formatEnergyNeeded(best.energyCost)} EN`;
}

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
    hint: nextHintLine(state),
  };
}
