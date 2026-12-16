import { lookup } from '@/lib/records';

import { SECONDS_PER_ENERGY } from '@/engine/energy';
import { traitsOf } from '@/engine/phaseTraits';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { DISCOVERY_CONSTANTS, getEdgeTravelMetrics } from '@/engine/starMapDiscovery';
import { bestLocalBody, knownMapOf, nearestUnscanned, rankDestinations } from './advisor';
import { contractGoal } from './contractRules';
import { deliverableHere } from './contracts';
import {
  financeDueForValue,
  financeGateOpen,
  hasPortHere,
  nearestKnownPort,
  sellableCargo,
  stacksListedAt,
  stacksValue,
} from './finance';
import { pathTo } from './graph';
import { shouldBorrow } from './loanAdvice';
import { undiscoveredSymbols } from './scoring';
import type { KnownMap } from './types';

export type TravelReason = 'CONTRACT' | 'CODEX_HINT' | 'FRONTIER' | 'FINANCE';

export type Objective =
  | { readonly kind: 'EVADE_PIRATES' }
  | { readonly kind: 'COMPLETE_CONTRACT'; readonly contractId: string }
  | { readonly kind: 'SELL_CARGO'; readonly symbol: string; readonly quantity: number }
  | { readonly kind: 'TAKE_LOAN' }
  | { readonly kind: 'MINE'; readonly bodyId: string; readonly newSymbols: readonly string[] }
  | { readonly kind: 'SCAN_BODY'; readonly bodyId: string; readonly newSymbols: readonly string[] }
  | {
      readonly kind: 'TRAVEL_TO';
      readonly nodeId: string;
      readonly reason: TravelReason;
      readonly newSymbols: readonly string[];
      readonly energyCost: number;
    }
  | { readonly kind: 'SCAN_SYSTEM' }
  | { readonly kind: 'ARRIVING'; readonly nodeId: string; readonly secondsLeft: number }
  | { readonly kind: 'WAIT_FOR_ENERGY'; readonly needed: number; readonly seconds: number }
  | { readonly kind: 'ACKNOWLEDGE_PIRATE_LOSS' }
  | { readonly kind: 'END_GAME' }
  | { readonly kind: 'EXPLORE_FREELY' };

const EXPLORE_FREELY: Objective = { kind: 'EXPLORE_FREELY' };

/** Energy a system/frontier scan costs, re-exported so StarBot need not import the engine. */
export const SCAN_SYSTEM_ENERGY_COST = DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST;

function selectedBody(state: GameState): CelestialBody | undefined {
  return (state.universeBodies[state.currentLocationId] ?? []).find(
    (b) => b.id === state.selectedBodyId
  );
}

function waitOrGo(state: GameState, needed: number, go: Objective): Objective {
  if (state.currentEnergy >= needed) return go;
  const seconds = Math.ceil((needed - state.currentEnergy) * SECONDS_PER_ENERGY);
  return { kind: 'WAIT_FOR_ENERGY', needed, seconds };
}

function firstLegEnergy(state: GameState, path: readonly string[]): number {
  const edge = state.universeEdges.find(
    (e) =>
      (e.sourceId === state.currentLocationId && e.targetId === path[0]) ||
      (e.targetId === state.currentLocationId && e.sourceId === path[0])
  );
  return edge ? getEdgeTravelMetrics(edge.distanceLY).energyCost : 0;
}

function travel(state: GameState, map: KnownMap, nodeId: string, reason: TravelReason): Objective {
  const node = lookup(state.universeNodes, nodeId);
  const go: Objective = {
    kind: 'TRAVEL_TO',
    nodeId,
    reason,
    newSymbols: node ? undiscoveredSymbols(state, node.resourceHints) : [],
    energyCost: map.table.dist.get(nodeId) ?? 0,
  };
  // A plotted route flies first, so its first leg is the one the Energy must cover.
  const path =
    state.activeRoute.length > 0
      ? state.activeRoute
      : pathTo(map.table, state.currentLocationId, nodeId);
  return waitOrGo(state, firstLegEnergy(state, path), go);
}

function bodyObjective(state: GameState, body: CelestialBody): Objective | null {
  const mineable = undiscoveredSymbols(state, body.minableElements);
  const orbiting = state.gamePhase === 'ORBITING_BODY';
  const unscanned = orbiting && !state.scannedBodyIds.includes(body.id);
  const hinted = undiscoveredSymbols(state, body.resourceHints);
  if (unscanned && hinted.length > 0) {
    return { kind: 'SCAN_BODY', bodyId: body.id, newSymbols: hinted };
  }
  return mineable.length > 0 ? { kind: 'MINE', bodyId: body.id, newSymbols: mineable } : null;
}

function localObjective(state: GameState): Objective | null {
  const selected = selectedBody(state);
  if (traitsOf(state).onBody) {
    const own = selected ? bodyObjective(state, selected) : null;
    if (own) return own;
    // The surface underfoot is exhausted: the next body in this system is the local
    // objective (reached via takeoff/hub, which the advice draft sequences).
    const target = bestLocalBody(state, selected?.id);
    return target
      ? {
          kind: 'SCAN_BODY',
          bodyId: target.id,
          newSymbols: undiscoveredSymbols(state, target.resourceHints),
        }
      : null;
  }
  const target = bestLocalBody(state);
  if (!target) return null;
  return {
    kind: 'SCAN_BODY',
    bodyId: target.id,
    newSymbols: undiscoveredSymbols(state, target.resourceHints),
  };
}

/** The bank hint: docked with the same borrowing rule the Oracle follows (see `shouldBorrow`). */
function loanObjective(state: GameState): Objective | null {
  return shouldBorrow(state) ? { kind: 'TAKE_LOAN' } : null;
}

function contractObjective(state: GameState, map: KnownMap): Objective | null {
  const goal = contractGoal(state, map.table);
  return goal === null ? null : travel(state, map, goal, 'CONTRACT');
}

/**
 * The finance leg: when credits are the binding constraint, sell the hold — here at a
 * port that lists it, or by travelling to the nearest known port that does. Contract
 * reservations stay in the hold (see `sellableCargo`), and fog rules are unchanged: only
 * revealed ports count.
 */
function financeObjective(state: GameState, map: KnownMap): Objective | null {
  if (!financeGateOpen(state)) return null;
  const stacks = sellableCargo(state);
  if (!financeDueForValue(state, stacksValue(stacks))) return null;
  const listedHere = stacksListedAt(state, state.currentLocationId, stacks);
  if (hasPortHere(state) && listedHere.length > 0) {
    const [stack] = listedHere;
    return { kind: 'SELL_CARGO', symbol: stack.symbol, quantity: stack.quantity };
  }
  const port = nearestKnownPort(
    state,
    map.table.dist,
    stacks.map((held) => held.symbol)
  );
  return port === null ? null : travel(state, map, port, 'FINANCE');
}

function explorationObjective(state: GameState, map: KnownMap): Objective {
  const ranked = rankDestinations(state, 1, map);
  if (ranked.length > 0) return travel(state, map, ranked[0].nodeId, 'CODEX_HINT');
  if (!state.scannedSystemIds.includes(state.currentLocationId)) {
    const cost = DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST;
    return waitOrGo(state, cost, { kind: 'SCAN_SYSTEM' });
  }
  const frontier = nearestUnscanned(state, map);
  return frontier === null ? EXPLORE_FREELY : travel(state, map, frontier, 'FRONTIER');
}

function inFlightObjective(state: GameState): Objective | null {
  if (state.gamePhase === 'MINIGAME' && traitsOf(state).inTransitFamily) {
    return { kind: 'EVADE_PIRATES' };
  }
  if (state.gamePhase === 'PIRATE_LOSS') return { kind: 'ACKNOWLEDGE_PIRATE_LOSS' };
  const hop = state.activeHop;
  const flying = state.gamePhase === 'IN_TRANSIT';
  if (flying && hop) {
    return { kind: 'ARRIVING', nodeId: hop.toNodeId, secondsLeft: hop.remainingSeconds };
  }
  if (state.gamePhase === 'END_GAME') return { kind: 'END_GAME' };
  return state.gamePhase === 'INSTALL_GATE' ? EXPLORE_FREELY : null;
}

/**
 * The one thing most worth doing now, as data. At a port or in a system a deliverable contract
 * outranks everything, and a contract target outranks a local body or a Codex hint only while the
 * contract can still be delivered (time left and, for supply orders, the cargo). When credits are
 * the binding constraint, selling cargo outranks local discovery but not a contract delivery.
 */
export function nextObjective(state: GameState): Objective {
  const fixed = inFlightObjective(state);
  if (fixed) return fixed;
  const delivery = deliverableHere(state);
  if (delivery) return { kind: 'COMPLETE_CONTRACT', contractId: delivery.id };
  const map = knownMapOf(state);
  const onSurface = traitsOf(state).onBody;
  const contract = onSurface ? null : contractObjective(state, map);
  const priority = contract ?? financeObjective(state, map) ?? loanObjective(state);
  return priority ?? localObjective(state) ?? explorationObjective(state, map);
}

/**
 * Fog of war: a travel objective names only the elements found on scanned bodies at its
 * destination. Hints on unscanned bodies are not shown to the player.
 */
export function visibleObjective(state: GameState, objective: Objective): Objective {
  if (objective.kind !== 'TRAVEL_TO') return objective;
  const scannedAtDestination = (state.universeBodies[objective.nodeId] ?? [])
    .filter((body) => state.scannedBodyIds.includes(body.id))
    .flatMap((body) => body.minableElements);
  return {
    ...objective,
    newSymbols: objective.newSymbols.filter((symbol) => scannedAtDestination.includes(symbol)),
  };
}
