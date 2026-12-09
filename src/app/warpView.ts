import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import { contractOrderLabel } from '@/lib/contractView';
import { formatClock } from '@/lib/game';
import type { WaitCard } from '@/components/screens/StarTravelScreen';

export interface WarpView {
  /** `2:57`. */
  readonly arrivesIn: string;
  /** Wall-clock arrival time in the player's locale, e.g. `7:42 PM`. */
  readonly arrivalClock: string;
  readonly progress: number;
  readonly waitCards: readonly WaitCard[];
}

function contractCards(state: GameState, toNodeId: string): WaitCard[] {
  return state.activeContracts
    .filter((contract) => contract.destinationSystemId === toNodeId)
    .map((contract) => ({
      id: contract.id,
      title: `Deliver: ${contractOrderLabel(contract)}`,
      detail: `Pays ${contract.bidCredits.toLocaleString()} CR on arrival`,
    }));
}

/** Destination hints appear only once the system is on the player's map (fog of war). */
function hintCards(state: GameState, toNodeId: string): WaitCard[] {
  const node = lookup(state.universeNodes, toNodeId);
  if (!node || !state.revealedNodeIds.includes(toNodeId) || node.resourceHints.length === 0) {
    return [];
  }
  return [{ id: 'hints', title: `${node.name} may hold`, detail: node.resourceHints.join(', ') }];
}

/** Display-only warp numbers; `nowMs` is injected so the arrival clock stays testable. */
export function buildWarpView(
  state: GameState,
  nowMs: number,
  legDurationSeconds: number
): WarpView {
  const hop = state.activeHop;
  const remaining = hop?.remainingSeconds ?? 0;
  const arrival = new Date(nowMs + remaining * 1000);
  return {
    arrivesIn: formatClock(remaining),
    arrivalClock: arrival.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    progress:
      legDurationSeconds > 0 ? ((legDurationSeconds - remaining) / legDurationSeconds) * 100 : 0,
    waitCards: hop
      ? [...contractCards(state, hop.toNodeId), ...hintCards(state, hop.toNodeId)]
      : [],
  };
}
