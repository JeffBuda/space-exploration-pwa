import { routeRisk } from '@/engine/laneIntel';
import type { GameState } from '@/engine/gameStateMachine.types';
import { codexStatus, knownMapOf, rankDestinations } from '@/playkit/autopilot/advisor';
import { ELEMENTS } from '@/lib/elements';
import { lookup } from '@/lib/records';
import type { CodexHint, WhereNextView } from '@/lib/codexView';
import { routeSafety } from './routeSheetView';

/** How many picks "Where next?" offers. */
const WHERE_NEXT_COUNT = 3;

/** Atomic numbers of undiscovered elements that a revealed system hints at. */
export function hintedElementIds(state: GameState): readonly number[] {
  return Object.entries(codexStatus(state))
    .filter(([, status]) => status === 'hinted')
    .map(([atomicNumber]) => Number(atomicNumber));
}

function isCloser(cost: number | null, best: CodexHint | undefined): boolean {
  if (best === undefined) return true;
  return cost !== null && (best.energyCost === null || cost < best.energyCost);
}

/** For each hinted element, the cheapest revealed system that hints at it. Never an unrevealed one. */
export function buildHintSources(state: GameState): Readonly<Record<number, CodexHint>> {
  const hinted = new Set(hintedElementIds(state));
  const { table } = knownMapOf(state);
  const sources: Record<number, CodexHint> = {};
  for (const id of [...state.revealedNodeIds].sort((a, b) => a.localeCompare(b))) {
    const node = lookup(state.universeNodes, id);
    if (!node) continue;
    const cost = table.dist.get(id) ?? null;
    for (const symbol of node.resourceHints) {
      const atomicNumber = ELEMENTS.find((e) => e.symbol === symbol)?.atomicNumber;
      if (atomicNumber === undefined || !hinted.has(atomicNumber)) continue;
      if (isCloser(cost, sources[atomicNumber])) {
        sources[atomicNumber] = { systemName: node.name, energyCost: cost };
      }
    }
  }
  return sources;
}

/** The top picks for "Where next?", in the advisor's order, each with the risk of its route. */
export function buildWhereNext(state: GameState): readonly WhereNextView[] {
  return rankDestinations(state, WHERE_NEXT_COUNT).map((pick) => {
    const stops = [state.currentLocationId, ...pick.path];
    const legs = stops
      .slice(0, -1)
      .map((from, i) => ({ fromNodeId: from, toNodeId: stops[i + 1] }));
    return {
      nodeId: pick.nodeId,
      name: lookup(state.universeNodes, pick.nodeId)?.name ?? pick.nodeId,
      energyCost: pick.energyCost,
      newSymbols: pick.newSymbols,
      safety: routeSafety(routeRisk(state, legs)),
    };
  });
}
