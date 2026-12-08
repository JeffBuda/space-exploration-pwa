import { lookup } from '@/lib/records';

import { MAX_ACTIVE_CONTRACTS } from '@/engine/constants';
import { getDeliveryBlocker } from '@/engine/gameStateMachine.contracts';
import type { ActiveContract, GameState } from '@/engine/gameStateMachine.types';
import { cargoCovers, pursuableStops, UNTIMED } from './contractRules';
import { decide } from './decisions';
import { nearestStop, pathTo } from './graph';
import {
  knownSubgraph,
  lastPickSlot,
  legMetrics,
  offersAt,
  pathTable,
  type AutopilotMemory,
} from './memory';
import type { ContractPick, Decision, TourStop } from './types';

function pathSeconds(
  state: GameState,
  from: string,
  stops: readonly string[],
  memory: AutopilotMemory
): number {
  let at = from;
  let seconds = 0;
  for (const stop of stops) {
    seconds += legMetrics(state, at, stop, memory).durationSeconds;
    at = stop;
  }
  return seconds;
}

/**
 * Nearest-neighbour delivery tour over the known map. Null when a stop is unreachable or a
 * deadline cannot be met by pure travel time; otherwise the total energy needed.
 */
function planTourEnergy(
  state: GameState,
  stops: readonly TourStop[],
  memory: AutopilotMemory
): number | null {
  const edges = knownSubgraph(state, memory).knownEdges;
  let at = state.currentLocationId;
  let pending = stops;
  let elapsed = 0;
  let energy = 0;
  while (pending.length > 0) {
    const table = pathTable(edges, at, memory);
    if (pending.some((s) => !table.dist.has(s.id))) return null;
    const next = nearestStop(table, pending);
    elapsed += pathSeconds(state, at, pathTo(table, at, next.id), memory);
    if (elapsed > next.deadline - 1) return null;
    energy += table.dist.get(next.id) ?? 0;
    at = next.id;
    pending = pending.filter((s) => s !== next);
  }
  return energy;
}

export function deliverableHere(state: GameState): ActiveContract | undefined {
  return state.activeContracts.find((c) => getDeliveryBlocker(state, c) === null);
}

export function completeHere(state: GameState): Decision | null {
  const contract = deliverableHere(state);
  if (!contract) return null;
  const payload = { contractId: contract.id };
  return decide({ type: 'COMPLETE_CONTRACT', payload }, `deliver ${contract.id}`);
}

function choosePick(state: GameState, memory: AutopilotMemory): ContractPick | null {
  const here = state.currentLocationId;
  if (state.activeContracts.length >= MAX_ACTIVE_CONTRACTS) return null;
  if (!lookup(state.universeNodes, here)?.hasSpaceport) return null;
  const budget = state.activeContracts.length === 0 ? state.maxEnergy : state.currentEnergy;
  const held = pursuableStops(state);
  let best: (ContractPick & { score: number }) | null = null;
  for (const listing of offersAt(state, here, memory)) {
    if (memory.takenContractIds.has(listing.id) || listing.depositCredits > state.credits) continue;
    if (!cargoCovers(state, listing)) continue;
    const stop = { id: listing.destinationSystemId, deadline: listing.timeLimitSeconds ?? UNTIMED };
    const energy = planTourEnergy(state, [...held, stop], memory);
    if (energy === null || energy > budget) continue;
    const score = listing.bidCredits / (energy + 1);
    if (best === null || score > best.score) best = { listing, energy, score };
  }
  return best;
}

/**
 * Best contract to take at the current port: highest payout per energy among the listings whose
 * whole delivery tour (with the contracts already held) fits the energy budget and every
 * deadline. With nothing held the bot may first recharge, so the budget is a full tank; otherwise
 * it is the energy on hand, because waiting would burn the clocks of the contracts it carries.
 */
export function pickContract(state: GameState, memory: AutopilotMemory): ContractPick | null {
  const key = [
    state.activeContracts,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.cargo,
    state.currentLocationId,
    state.credits,
    state.currentEnergy,
    memory.takenContractIds,
  ];
  const slot = lastPickSlot(memory);
  if (slot.value?.key.every((part, i) => part === key[i])) return slot.value.pick;
  const pick = choosePick(state, memory);
  slot.value = { key, pick };
  return pick;
}
