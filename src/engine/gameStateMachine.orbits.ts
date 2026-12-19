/**
 * Handler functions for orbiting, landing, mining, victory, and route/map
 * phases. Each handler is pure and copy-on-write; route/map actions preserve
 * the underlying `gamePhase`.
 */
import type { GameState, GameAction } from './gameStateMachine.types';
import { SAVED_COURSE_SLOT_ID, TOTAL_CODEX_ELEMENTS } from './constants';
import { getElementBySymbol } from '@/lib/game';
import {
  DISCOVERY_CONSTANTS,
  getKnownUniverseSubgraph,
  revealAdjacentOnSystemScan,
} from './starMapDiscovery';
import { isValidAnchoredRoute, routeAnchorId, selectNodeInEditMode } from './routeEngine';
import { bumpMilestone } from './milestoneTracker';
import { recordDiscovery } from './discovery';
import { codexVictoryOutcome, enterEndGame, recordLanding } from './financials';
import { cumulativeTimeSeconds, earnedProfitSharePct, type ColonyEstablishment } from './colony';

// ── Orbiting body ────────────────────────────────────────────────────────────

export function handleBackToSystem(state: GameState): GameState {
  if (state.gamePhase !== 'ORBITING_BODY') return state;
  return { ...state, selectedBodyId: null, gamePhase: 'STAR_SYSTEM_HUB' };
}

// ── Landed mining ────────────────────────────────────────────────────────────

export function handleSelectMiningElement(state: GameState, action: GameAction): GameState {
  const { elementSymbol } = (action as { payload: { elementSymbol: string } }).payload;
  if (state.gamePhase !== 'LANDED_MINING' || !getElementBySymbol(elementSymbol)) return state;
  return {
    ...state,
    miningElement: (action as { payload: { elementSymbol: string } }).payload.elementSymbol,
    // Re-selecting the active element keeps its accrued cycle progress.
    miningProgressSeconds:
      state.miningElement ===
      (action as { payload: { elementSymbol: string } }).payload.elementSymbol
        ? state.miningProgressSeconds
        : 0,
    gamePhase: 'LANDED_MINING',
  };
}

export interface MinedUnits {
  readonly elementSymbol: string;
  readonly units: number;
  readonly atomicNumber: number;
}

/**
 * Credit finished extraction cycles to the hold. Not an action: only the engine's own
 * mining timer (`advanceMiningTime`) calls it, so no payload can mint cargo.
 */
export function handleAdvanceMining(state: GameState, mined: MinedUnits): GameState {
  const { elementSymbol, units, atomicNumber } = mined;
  if (units <= 0) return state;

  const current = state.cargo[elementSymbol] ?? 0;
  const afterCargo: GameState = {
    ...state,
    cargo: { ...state.cargo, [elementSymbol]: current + units },
  };
  const discovered = recordDiscovery(afterCargo, elementSymbol, atomicNumber, 'MINING');
  const afterDiscovery: GameState = {
    ...afterCargo,
    discoveredElementIds: discovered.discoveredElementIds,
    lastDiscovery: discovered.lastDiscovery,
  };
  const landed = recordLanding(afterDiscovery, afterDiscovery.selectedBodyId);
  const afterLanding: GameState = {
    ...afterDiscovery,
    landedBodyIds: landed.landedBodyIds,
  };

  // Track mining of Rare or Exotic (epic/legendary) elements for the Exotic Prospector achievement.
  const element = getElementBySymbol(elementSymbol);
  const isRareOrExotic =
    element &&
    (element.rarity === 'rare' || element.rarity === 'epic' || element.rarity === 'legendary');
  const result: GameState = isRareOrExotic
    ? { ...afterLanding, milestones: { ...afterLanding.milestones, minedExoticOrRare: true } }
    : afterLanding;

  if (!result.endlessMode && result.discoveredElementIds.length >= TOTAL_CODEX_ELEMENTS) {
    return enterEndGame(result, codexVictoryOutcome());
  }
  return result;
}

export function handleTakeOff(state: GameState): GameState {
  if (state.gamePhase !== 'LANDED_MINING') return state;
  const establishment = state.colonyEstablishment;
  const next =
    establishment !== null && state.selectedBodyId === establishment.bodyId
      ? forfeitPartialEstablishmentProgress(state, establishment)
      : state;
  return { ...next, miningElement: null, miningProgressSeconds: 0, gamePhase: 'ORBITING_BODY' };
}

/**
 * Takeoff forfeits partial progress toward the next profit-share tier: completed tiers are
 * kept, anything below 1% cancels cleanly.
 */
function forfeitPartialEstablishmentProgress(
  state: GameState,
  establishment: ColonyEstablishment
): GameState {
  const tier = earnedProfitSharePct(establishment.progressSeconds);
  if (tier === 0) {
    // Less than 1% earned: cancelling cleanly leaves no establishment behind.
    return { ...state, colonyEstablishment: null };
  }
  // Forfeit partial progress toward the next tier; only completed tiers survive takeoff.
  return {
    ...state,
    colonyEstablishment: { ...establishment, progressSeconds: cumulativeTimeSeconds(tier) },
  };
}

// ── Codex victory ────────────────────────────────────────────────────────────

export function handleContinueEndlessMode(state: GameState): GameState {
  if (state.gamePhase !== 'END_GAME' || state.endGameOutcome?.outcome === 'BANKRUPTCY')
    return state;
  return {
    ...state,
    endlessMode: true,
    endGameOutcome: null,
    activeRoute: [],
    currentLocationId: 'sol',
    activeHop: null,
    ambushTriggeredThisLeg: false,
    gamePhase: 'STAR_SYSTEM_HUB',
    visitedSystemIds: state.visitedSystemIds.includes('sol')
      ? state.visitedSystemIds
      : [...state.visitedSystemIds, 'sol'],
  };
}

// ── Route / map actions (preserve underlying gamePhase) ──────────────────────

/** Own-property node lookup: ids like 'constructor' must not resolve via the prototype. */
function hasNode(nodes: Readonly<Record<string, unknown>>, nodeId: string): boolean {
  return Object.prototype.hasOwnProperty.call(nodes, nodeId);
}

/**
 * Plot a stop onto the route. The stop must be a known system joined to the
 * current tail by a direct known hyperlane, so every hop starts where the
 * previous one ended. Anything else (unknown, duplicate, the origin, a
 * non-adjacent system) leaves the state untouched; nothing is ever bridged.
 */
export function handlePlotRouteNode(state: GameState, action: GameAction): GameState {
  const { nodeId } = (action as { payload: { nodeId: string } }).payload;
  const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  if (!hasNode(knownNodes, nodeId)) return state;
  const next = [...state.activeRoute, nodeId];
  if (!isValidAnchoredRoute(routeAnchorId(state), next, knownEdges)) return state;
  return { ...state, activeRoute: next };
}

/**
 * Edit-mode tap, resolved atomically over the known subgraph: the current
 * system clears, the tail pops, an earlier stop truncates, and a system directly
 * joined to the tail appends. Rejected taps leave the state untouched.
 */
export function handleTapRouteNode(state: GameState, action: GameAction): GameState {
  const { nodeId } = (action as { payload: { nodeId: string } }).payload;
  const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  // The destination of the leg in flight is fixed: no tap can alter it.
  if (nodeId === state.activeHop?.toNodeId) return state;
  const anchor = routeAnchorId(state);
  if (nodeId !== anchor && !hasNode(knownNodes, nodeId)) return state;
  const result = selectNodeInEditMode({
    currentLocationId: anchor,
    activeRoute: state.activeRoute,
    tappedNodeId: nodeId,
    nodes: { ...knownNodes },
    edges: knownEdges,
  });
  return result.error === null ? { ...state, activeRoute: result.activeRoute } : state;
}

export function handleClearRoute(state: GameState): GameState {
  return { ...state, activeRoute: [] };
}

export function handleSaveRouteSlot(state: GameState): GameState {
  if (state.activeRoute.length === 0) return state;
  return {
    ...state,
    routeSlots: { ...state.routeSlots, [SAVED_COURSE_SLOT_ID]: state.activeRoute },
  };
}

/**
 * System Scan: spend `SYSTEM_SCAN_ENERGY_COST`, mark `targetId` scanned, and
 * reveal its 1..5 adjacent systems plus the connecting hyperlanes. Unknown,
 * unrevealed, or already-scanned systems — and unaffordable scans — leave the
 * state untouched, preserving `scanned ⊆ revealed ⊆ universeNodes`.
 */
function scanSystem(state: GameState, targetId: string): GameState {
  if (!hasNode(state.universeNodes, targetId)) return state;
  if (!state.revealedNodeIds.includes(targetId)) return state;
  if (state.scannedSystemIds.includes(targetId)) return state;
  if (state.currentEnergy < DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST) return state;
  const scan = revealAdjacentOnSystemScan(
    state.universeNodes,
    state.revealedNodeIds,
    state.scannedSystemIds,
    targetId,
    state.universeEdges
  );
  return {
    ...state,
    currentEnergy: state.currentEnergy - DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST,
    revealedNodeIds: scan.revealedNodeIds,
    scannedSystemIds: scan.scannedSystemIds,
    universeNodes: scan.universeNodes,
  };
}

/** Scan the system the ship is currently in (not available mid-hop). */
export function handleScanCurrentSystem(state: GameState): GameState {
  if (state.activeHop !== null) return state;
  return scanSystem(state, state.currentLocationId);
}

/** Chart a frontier edge; only a successful chart advances the Frontier Cartographer counter. */
export function handleChartFrontierEdge(state: GameState, action: GameAction): GameState {
  const { frontierNodeId } = (action as { payload: { frontierNodeId: string } }).payload;
  const next = scanSystem(state, frontierNodeId);
  if (next === state) return state;
  return { ...next, milestones: bumpMilestone(next.milestones, 'frontierEdgesChartedCount') };
}
