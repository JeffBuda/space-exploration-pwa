import { PIRATE_EMPTY_HOLD_ENERGY_PENALTY } from '@/engine/constants';
import { routeRisk, type RouteRisk } from '@/engine/laneIntel';
import { canEngageWarp } from '@/engine/actionRules';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { RouteSummary } from '@/engine/mapTypes';
import { formatDuration } from '@/lib/game';
import { formatEnergyNeeded } from '@/lib/hudFormat';
import type { RouteSheetView } from '@/lib/routeSheetView';

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

/** The safety badge for a route's known lanes. */
export function routeSafety(risk: RouteRisk): RouteSheetView['safety'] {
  if (risk.pirated > 0)
    return { tone: 'danger', label: `☠ ${plural(risk.pirated, 'pirated lane')}` };
  if (risk.unknown > 0) {
    return { tone: 'caution', label: plural(risk.unknown, 'unexplored lane') };
  }
  return { tone: 'success', label: '✓ Safe lanes' };
}

function stakesOf(risk: RouteRisk): string | null {
  if (risk.pirated + risk.unknown === 0) return null;
  const subject = risk.pirated > 0 ? 'Pirates will' : 'An ambush would';
  const entries = Object.entries(risk.worstCaseToll);
  if (entries.length === 0) {
    return `${subject} drain ${PIRATE_EMPTY_HOLD_ENERGY_PENALTY} EN: your hold is empty.`;
  }
  return `${subject} take ${entries.map(([symbol, qty]) => `${qty} × ${symbol}`).join(', ')}.`;
}

/** The peek at a planned route, or null when there is nothing planned. */
export function buildRouteSheetView(
  state: GameState,
  summary: RouteSummary
): RouteSheetView | null {
  const last = summary.legs.at(-1);
  if (!last) return null;
  const risk = routeRisk(state, summary.legs);
  return {
    destination: last.toNodeName,
    hops: summary.legs.length,
    energyCost: summary.totalEnergyCost,
    duration: formatDuration(summary.totalDurationSeconds),
    arriveWith: summary.canAfford
      ? Math.floor(state.currentEnergy - summary.totalEnergyCost)
      : null,
    safety: routeSafety(risk),
    stakes: stakesOf(risk),
    warpAvailable: canEngageWarp(state.gamePhase),
    blockedReason: summary.canAfford
      ? null
      : `Need ${formatEnergyNeeded(summary.energyShortfall)} more EN`,
  };
}
