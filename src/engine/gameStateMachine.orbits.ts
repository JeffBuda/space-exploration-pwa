/**
 * Handler functions for orbiting, landing, mining, victory, and route/map
 * phases. Each handler is pure and copy-on-write; route/map actions preserve
 * the underlying `gamePhase`.
 */
import { lookup } from '@/lib/records';
import type { GameState, GameAction } from './gameStateMachine.types';
import { GAME_CONSTANTS, TOTAL_CODEX_ELEMENTS } from './constants';
import { getElementBySymbol } from '@/lib/game';
import {
  DISCOVERY_CONSTANTS,
  applyArrivalDiscovery,
  getKnownUniverseSubgraph,
  revealAdjacentOnSystemScan,
} from './starMapDiscovery';
import { isValidAnchoredRoute, sanitizeAnchoredRoute, selectNodeInEditMode } from './routeEngine';
import { bumpMilestone } from './milestoneTracker';

// ── Orbiting body ────────────────────────────────────────────────────────────

export function handleStartOrAdvanceScan(state: GameState, action: GameAction): GameState {
  const { bodyId } = (action as { payload: { bodyId: string } }).payload;
  const scanned = state.scannedBodyIds.includes(bodyId)
    ? state.scannedBodyIds
    : [...state.scannedBodyIds, bodyId];
  // Initialize scan timer on first scan attempt
  const scanRemainingSeconds = state.scannedBodyIds.includes(bodyId)
    ? state.scanRemainingSeconds
    : GAME_CONSTANTS.BODY_SCAN_DURATION_SECONDS;
  return {
    ...state,
    selectedBodyId: bodyId,
    scannedBodyIds: scanned,
    gamePhase: 'ORBITING_BODY',
    scanRemainingSeconds,
  };
}

export function handleApproachLanding(state: GameState): GameState {
  if (!state.selectedBodyId || !state.scannedBodyIds.includes(state.selectedBodyId)) return state;
  const body = lookup(state.universeBodies, state.currentLocationId)?.find(
    (b) => b.id === state.selectedBodyId
  );
  const landingDuration = body?.landingDuration ?? 20;
  return { ...state, gamePhase: 'LANDING_APPROACH', descentRemainingSeconds: landingDuration };
}

export function handleBackToSystem(state: GameState): GameState {
  return { ...state, selectedBodyId: null, gamePhase: 'STAR_SYSTEM_HUB', scanRemainingSeconds: 0 };
}

// ── Landing approach ─────────────────────────────────────────────────────────

export function handleAdvanceLanding(state: GameState, action: GameAction): GameState {
  const safety = (action as { payload: { safety: 'Safe' | 'Unsafe' } }).payload.safety;
  const nextPhase = safety === 'Safe' ? 'LANDED_MINING' : 'UNSAFE_RECOVERY';
  const next: GameState = { ...state, gamePhase: nextPhase, descentRemainingSeconds: 0 };
  // A Safe touchdown counts toward First Touchdown.
  if (safety !== 'Safe') return next;
  return { ...next, milestones: bumpMilestone(next.milestones, 'safeLandingsCount') };
}

export function handleAbortLanding(state: GameState): GameState {
  return { ...state, gamePhase: 'ORBITING_BODY', descentRemainingSeconds: 0 };
}

// ── Unsafe recovery ──────────────────────────────────────────────────────────

export function handleAcceptTowRecovery(state: GameState): GameState {
  return {
    ...state,
    cargo: {},
    currentLocationId: state.lastSpaceportSystemId,
    ...applyArrivalDiscovery(
      state.universeNodes,
      state.revealedNodeIds,
      state.lastSpaceportSystemId
    ),
    activeRoute: [],
    activeHop: null,
    ambushTriggeredThisLeg: false,
    gamePhase: 'SPACEPORT_WELCOME',
  };
}

// ── Landed mining ────────────────────────────────────────────────────────────

export function handleSelectMiningElement(state: GameState, action: GameAction): GameState {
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

export function handleAdvanceMining(state: GameState, action: GameAction): GameState {
  const { elementSymbol, units, atomicNumber } = (
    action as {
      payload: { elementSymbol: string; units: number; atomicNumber: number };
    }
  ).payload;
  if (units <= 0) return state;

  const next: GameState = { ...state };
  const current = next.cargo[elementSymbol] ?? 0;
  next.cargo = { ...next.cargo, [elementSymbol]: current + units };
  if (!next.discoveredElementIds.includes(atomicNumber)) {
    next.discoveredElementIds = [...next.discoveredElementIds, atomicNumber];
  }

  // Track mining of Rare or Exotic (epic/legendary) elements for the Exotic Prospector achievement.
  const element = getElementBySymbol(elementSymbol);
  const isRareOrExotic =
    element &&
    (element.rarity === 'rare' || element.rarity === 'epic' || element.rarity === 'legendary');
  if (isRareOrExotic) {
    next.milestones = {
      ...next.milestones,
      minedExoticOrRare: true,
    };
  }

  if (!next.endlessMode && next.discoveredElementIds.length >= TOTAL_CODEX_ELEMENTS) {
    return { ...next, gamePhase: 'CODEX_VICTORY' };
  }
  return next;
}

export function handleTakeOff(state: GameState): GameState {
  return { ...state, miningElement: null, miningProgressSeconds: 0, gamePhase: 'ORBITING_BODY' };
}

// ── Codex victory ────────────────────────────────────────────────────────────

export function handleContinueEndlessMode(state: GameState): GameState {
  return {
    ...state,
    endlessMode: true,
    activeRoute: [],
    currentLocationId: 'sol',
    activeHop: null,
    ambushTriggeredThisLeg: false,
    gamePhase: 'STAR_SYSTEM_HUB',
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
  if (!isValidAnchoredRoute(state.currentLocationId, next, knownEdges)) return state;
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
  if (nodeId !== state.currentLocationId && !hasNode(knownNodes, nodeId)) return state;
  const result = selectNodeInEditMode({
    currentLocationId: state.currentLocationId,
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

export function handleSaveRouteSlot(state: GameState, action: GameAction): GameState {
  return {
    ...state,
    routeSlots: {
      ...state.routeSlots,
      [(action as { payload: { slotId: string } }).payload.slotId]: state.activeRoute,
    },
  };
}

export function handleLoadRouteSlot(state: GameState, action: GameAction): GameState {
  const slot = lookup(state.routeSlots, (action as { payload: { slotId: string } }).payload.slotId);
  if (!slot) return state;
  const { knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  // Auto-reverse when the ship is already at the saved route's destination so
  // loading the slot heads back the way it came.
  let route: readonly string[] = slot;
  if (route.length > 0 && state.currentLocationId === route[route.length - 1]) {
    route = route.reduceRight<string[]>((acc, id) => [...acc, id], []);
  }
  // Drop a leading stop equal to the current system, then require the whole
  // chain to be contiguous over known hyperlanes (this also rejects unrevealed stops).
  const stops = sanitizeAnchoredRoute(state.currentLocationId, route);
  if (!isValidAnchoredRoute(state.currentLocationId, stops, knownEdges)) return state;
  return { ...state, activeRoute: stops };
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
