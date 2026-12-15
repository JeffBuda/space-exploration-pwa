/**
 * Read-only lists of the charted map for the Ship Co-Pilot: `chart` (the systems one known
 * hyperlane away) and `systems` (every charted system). Both use the fog-of-war map view, so a
 * system the player has not revealed never appears.
 */
import { computeRouteSummary } from '@/engine/routeEngine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { formatDisplayNumber, formatWholeNumber } from './formatNumber';
import { formatDuration } from '@/lib/game';
import { buildKnownMapView } from '@/lib/knownMap';
import { plural, readOnlyPlan, systemNameOf } from './copilotPlanSupport';
import type { CopilotPlan } from './copilotTypes';

interface NearbySystem {
  readonly name: string;
  readonly distanceLY: number;
  readonly line: string;
}

/** Every system one charted hyperlane from the ship, nearest first, with the cost of that hop. */
function nearbySystems(state: GameState): readonly NearbySystem[] {
  const { nodes, edges } = buildKnownMapView(state);
  const here = state.currentLocationId;
  const neighbours = edges.flatMap((edge) => {
    if (edge.sourceId === here) return [edge.targetId];
    return edge.targetId === here ? [edge.sourceId] : [];
  });
  return [...new Set(neighbours)]
    .map((id) => {
      const leg = computeRouteSummary(nodes, edges, here, [id], state.currentEnergy).legs.at(0);
      const name = systemNameOf(state, id);
      const cost = leg
        ? `${formatDisplayNumber(leg.distanceLY, { maximumFractionDigits: 1, minimumFractionDigits: 0 })} LY · ${formatWholeNumber(leg.energyCost)} EN · ${formatDuration(leg.durationSeconds)}`
        : 'no charted path';
      return { name, distanceLY: leg?.distanceLY ?? Infinity, line: `${name} · ${cost}` };
    })
    .sort((a, b) => a.distanceLY - b.distanceLY || a.name.localeCompare(b.name));
}

export function planChart(state: GameState): CopilotPlan {
  const here = systemNameOf(state, state.currentLocationId);
  const nearby = nearbySystems(state);
  const text =
    nearby.length === 0
      ? `No hyperlanes are charted from ${here} yet. Scan the system to chart its lanes.`
      : [`Nearby systems from ${here}:`, ...nearby.map((system) => `• ${system.line}`)].join('\n');
  return readOnlyPlan('List nearby systems', { text, viewOnMap: true });
}

function systemLine(state: GameState, id: string): string {
  const name = systemNameOf(state, id);
  const marks = [
    ...(id === state.currentLocationId ? ['you are here'] : []),
    state.scannedSystemIds.includes(id) ? 'scanned' : 'unscanned',
  ];
  return `${name} (${marks.join(', ')})`;
}

export function planSystems(state: GameState): CopilotPlan {
  const ids = Object.keys(buildKnownMapView(state).nodes).sort((a, b) =>
    systemNameOf(state, a).localeCompare(systemNameOf(state, b))
  );
  const lines = ids.map((id) => `• ${systemLine(state, id)}`);
  return readOnlyPlan('List charted systems', {
    text: [`Charted systems (${plural(ids.length, 'system')}):`, ...lines].join('\n'),
    viewOnMap: true,
  });
}
