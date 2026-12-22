/** `observe(state)`: the fog-safe read model that sb and its intents see (GRD-034). */

import { getAvailableContractsForPort } from '@/engine/contractEngine';
import { getDeliveryBlocker } from '@/engine/gameStateMachine.contracts';
import type { MinigameRegistry } from '@/engine/engineEnv';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { SAVED_COURSE_SLOT_ID } from '@/engine/constants';
import { routeAnchorId } from '@/engine/routeEngine';
import { getEdgeTravelMetrics } from '@/engine/starMapDiscovery';
import { marketAt } from '@/engine/portMarkets';
import { lookup } from '@/lib/records';
import type {
  FirstLeg,
  Observation,
  ObservedBody,
  ObservedFinances,
  ObservedLoan,
  ObservedPrice,
  ObservedSystemSummary,
} from './types';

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
  return Object.values(marketAt(state.portMarkets, state.currentLocationId).prices).map(
    (price) => ({
      symbol: price.symbol,
      atomicNumber: price.atomicNumber,
      bid: price.bid,
      ask: price.ask,
    })
  );
}

function activeMinigameOf(state: GameState, minigames: MinigameRegistry): string | null {
  const { active } = state.minigames;
  return active && minigames.get(active.kind)?.phase === state.gamePhase ? active.kind : null;
}

function hasSpaceport(state: GameState, nodeId: string): boolean {
  return lookup(state.universeNodes, nodeId)?.hasSpaceport ?? false;
}

function financesOf(state: GameState): ObservedFinances {
  const loanPaymentDue = state.activeLoans.reduce(
    (total, loan) => total + loan.pendingLoanCredits,
    0
  );
  return {
    maintenanceDue: Math.floor(state.pendingMaintenanceCredits),
    loanPaymentDue: Math.floor(loanPaymentDue),
    bankruptcyLimit: state.bankruptcyCreditLimit,
  };
}

function loansOf(state: GameState): readonly ObservedLoan[] {
  return state.activeLoans.map((loan) => ({
    id: loan.id,
    offerId: loan.offerId,
    systemId: loan.systemId,
    principalCredits: loan.principalCredits,
    interestRate: loan.interestRate,
    termHours: loan.termHours,
    totalOwedCredits: loan.totalOwedCredits,
    remainingPrincipalCredits: loan.remainingPrincipalCredits,
    hoursBilled: loan.hoursBilled,
    pendingLoanCredits: Math.floor(loan.pendingLoanCredits),
  }));
}

function revealedSystemsOf(state: GameState): readonly ObservedSystemSummary[] {
  const scannedSystems = new Set(state.scannedSystemIds);
  const scannedBodies = new Set(state.scannedBodyIds);
  return state.revealedNodeIds.flatMap((id): readonly ObservedSystemSummary[] => {
    const node = lookup(state.universeNodes, id);
    if (!node) return [];
    const bodies = lookup(state.universeBodies, id) ?? [];
    const planets = bodies.filter((body) => body.kind === 'planet');
    return [
      {
        id: node.id,
        name: node.name,
        hasSpaceport: node.hasSpaceport,
        scanned: scannedSystems.has(node.id),
        bodyCount: bodies.length,
        scannedBodyCount: bodies.filter((body) => scannedBodies.has(body.id)).length,
        planetCount: planets.length,
        scannedPlanetCount: planets.filter((body) => scannedBodies.has(body.id)).length,
        resourceHints: node.resourceHints,
      },
    ];
  });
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
    knownPirateEdgeIds: state.knownPirateEdgeIds,
    revealedSystems: revealedSystemsOf(state),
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
    endlessMode: state.endlessMode,
    activeMinigame: activeMinigameOf(state, minigames),
    minigameResultPending:
      state.minigames.pendingResult !== null && state.minigames.pendingResult !== undefined,
    minigameAttempt: state.minigames.active?.attempt ?? null,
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
    activeLoanCount: state.activeLoans.length,
    activeLoans: loansOf(state),
    finances: financesOf(state),
  };
}
