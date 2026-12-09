import { lanePriorRate, laneRisk } from '@/engine/laneIntel';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { RouteEdge } from '@/engine/mapTypes';
import type { LaneIntelView } from '@/lib/mapLens';

/** "≈ 1 in 8" for a 12% chance. */
export function priorLabel(rate: number): string {
  return `≈ 1 in ${Math.round(1 / rate)}`;
}

/** Per-lane intel for the Risk lens, built only from earned intel and the published prior. */
export function buildLaneIntelViews(
  state: GameState,
  edges: readonly RouteEdge[]
): Readonly<Record<string, LaneIntelView>> {
  return Object.fromEntries(
    edges.map((edge) => [
      edge.id,
      { kind: laneRisk(state, edge.id), prior: priorLabel(lanePriorRate(state, edge.id)) },
    ])
  );
}
