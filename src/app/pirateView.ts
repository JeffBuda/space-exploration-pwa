import { PIRATE_EMPTY_HOLD_ENERGY_PENALTY } from '@/engine/constants';
import { laneRisk } from '@/engine/laneIntel';
import { computePirateToll, findLaneEdge } from '@/engine/pirates';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getElementBySymbol } from '@/lib/game';
import { nextObjective } from '@/playkit/autopilot/objective';
import type { LossTeaching } from '@/lib/pirateTeaching';
import { describeObjective } from './objectiveCopy';
import { namesOf } from './nextStrip';

/** What losing the ambush costs, worded before the player tries to evade. */
export function ambushStakes(cargo: Readonly<Record<string, number>>): string {
  const taken = Object.entries(computePirateToll(cargo)).at(0);
  if (!taken) return `Empty hold: −${PIRATE_EMPTY_HOLD_ENERGY_PENALTY} EN`;
  const [symbol, quantity] = taken;
  const name = getElementBySymbol(symbol)?.name ?? symbol;
  return `Lose ${quantity} × ${name} — half of your most valuable stack`;
}

/** What the loss screen teaches: the lane is now remembered as pirated, and what to do next. */
export function lossTeaching(state: GameState): LossTeaching {
  const hop = state.activeHop;
  const names = namesOf(state);
  const edge = hop ? findLaneEdge(state.universeEdges, hop.fromNodeId, hop.toNodeId) : undefined;
  const marked = hop && edge && laneRisk(state, edge.id) === 'pirated';
  return {
    laneLine: marked
      ? `${names.node(hop.fromNodeId)} → ${names.node(hop.toNodeId)} is now marked ☠ on your chart`
      : null,
    nextStep: describeObjective(nextObjective(state), names),
  };
}
