/** `observe(state)`: the fog-safe read model that sb and its intents see (GRD-034). */

import { getAvailableContractsForPort } from '@/engine/contractEngine';
import { getDeliveryBlocker } from '@/engine/gameStateMachine.contracts';
import type { MinigameRegistry } from '@/engine/engineEnv';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { SAVED_COURSE_SLOT_ID } from '@/engine/constants';
import { routeAnchorId } from '@/engine/routeEngine';
import { getEdgeTravelMetrics } from '@/engine/starMapDiscovery';
import { getPortMarket } from '@/lib/market';
import { lookup } from '@/lib/records';
import type { FirstLeg, Observation, ObservedBody, ObservedPrice } from './types';

function observeBody(state: GameState, body: CelestialBody): ObservedBody {
  const scanned = state.scannedBodyIds.includes(body.id);
  return {
    id: body.id,
    name: body.name,
    kind: body.kind,
    scanned,
    resourceHints: body.resourceHints,
    safety: scanned ? body.safety : null,
    minableElements: scanned ? body.minableElements : [],
  };
}

function firstLegOf(state: GameState): FirstLeg | null {
  if (state.activeRoute.length === 0) return null;
  const anchorId = routeAnchorId(state);
  const toNodeId = state.activeRoute[0];
  const edge = state.universeEdges.find(
    (e) =>
      (e.sourceId === anchorId && e.targetId === toNodeId) ||
      (e.targetId === anchorId && e.sourceId === toNodeId)
  );
  if (!edge) return null;
  const { energyCost, durationSeconds } = getEdgeTravelMetrics(edge.distanceLY);
  return { toNodeId, energyCost, durationSeconds };
}

function marketOf(state: GameState): readonly ObservedPrice[] {
  if (state.gamePhase !== 'SPACEPORT_MARKET') return [];
  return Object.values(getPortMarket(state.currentLocationId).prices).map((price) => ({
    symbol: price.symbol,
    atomicNumber: price.atomicNumber,
    bid: price.bid,
    ask: price.ask,
  }));
}

function activeMinigameOf(state: GameState, minigames: MinigameRegistry): string | null {
  const { active } = state.minigames;
  return active && minigames.get(active.kind)?.phase === state.gamePhase ? active.kind : null;
}

function hasSpaceport(state: GameState, nodeId: string): boolean {
  return lookup(state.universeNodes, nodeId)?.hasSpaceport ?? false;
}

/** The games are injected (like the solver's oracles): playkit never imports a game. */
export function observe(state: GameState, minigames: MinigameRegistry): Observation {
  const here = state.currentLocationId;
  return {
    gamePhase: state.gamePhase,
    credits: state.credits,
    currentEnergy: state.currentEnergy,
    maxEnergy: state.maxEnergy,
    currentLocationId: here,
    lastSpaceportSystemId: state.lastSpaceportSystemId,
    activeRoute: state.activeRoute,
    activeHop: state.activeHop,
    savedCourse: lookup(state.routeSlots, SAVED_COURSE_SLOT_ID) ?? [],
    selectedBodyId: state.selectedBodyId,
    scannedBodyIds: state.scannedBodyIds,
    scannedSystemIds: state.scannedSystemIds,
    revealedNodeIds: state.revealedNodeIds,
    probes: state.probes,
    activeProbes: state.activeProbes,
    cargo: state.cargo,
    discoveredElementIds: state.discoveredElementIds,
    activeContracts: state.activeContracts,
    recentExpiredContracts: state.recentExpiredContracts,
    latestRetiredProbeNotice: state.latestRetiredProbeNotice,
    pendingDiscovery: Boolean(state.lastDiscovery),
    elapsedSeconds: state.elapsedSeconds,
    miningElement: state.miningElement,
    descentRemainingSeconds: state.descentRemainingSeconds,
    scanRemainingSeconds: state.scanRemainingSeconds,
    endlessMode: state.endlessMode,
    activeMinigame: activeMinigameOf(state, minigames),
    systemHasSpaceport: hasSpaceport(state, here),
    destinationHasSpaceport: hasSpaceport(state, state.activeHop?.toNodeId ?? here),
    firstLeg: firstLegOf(state),
    bodies: (lookup(state.universeBodies, here) ?? []).map((body) => observeBody(state, body)),
    market: marketOf(state),
    contractOffers:
      state.gamePhase === 'SPACEPORT_JOB_BOARD' ? getAvailableContractsForPort(state, here) : [],
    deliverableContractIds: state.activeContracts
      .filter((contract) => getDeliveryBlocker(state, contract) === null)
      .map((contract) => contract.id),
  };
}
