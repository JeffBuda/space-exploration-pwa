/**
 * Handler functions for orbiting, landing, mining, victory, and route/map
 * phases. Each handler is pure and copy-on-write; route/map actions preserve
 * the underlying `gamePhase`.
 */
import type { GameState, GameAction } from './gameStateMachine.types';
import { GAME_CONSTANTS, TOTAL_CODEX_ELEMENTS } from './constants';
import {
  DISCOVERY_CONSTANTS,
  getKnownUniverseSubgraph,
  revealAdjacentOnSystemScan,
  revealArrivedSystemOnly,
} from './starMapDiscovery';
import { expandRouteThroughEdges } from './routeEngine';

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
  const body = state.universeBodies[state.currentLocationId]?.find(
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
  return {
    ...state,
    gamePhase:
      (action as { payload: { safety: 'Safe' | 'Unsafe' } }).payload.safety === 'Safe'
        ? 'LANDED_MINING'
        : 'UNSAFE_RECOVERY',
    descentRemainingSeconds: 0,
  };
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
    revealedNodeIds: revealArrivedSystemOnly(state.revealedNodeIds, state.lastSpaceportSystemId),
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
  if (!next.endlessMode && next.discoveredElementIds.length >= TOTAL_CODEX_ELEMENTS) {
    return { ...next, gamePhase: 'CODEX_VICTORY' };
  }
  return next;
}

export function handleTakeOff(state: GameState): GameState {
  return { ...state, miningElement: null, gamePhase: 'ORBITING_BODY' };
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
 * Plot a stop onto the route. Pathfinding runs on the known/revealed subgraph
 * only, so routes can never target or cross unrevealed systems. Intermediate
 * known systems on the shortest known path are appended with the stop.
 */
export function handlePlotRouteNode(state: GameState, action: GameAction): GameState {
  const { nodeId } = (action as { payload: { nodeId: string } }).payload;
  const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds
  );
  if (!hasNode(knownNodes, nodeId)) return state;
  if (state.activeRoute.includes(nodeId)) return state;
  const tailId = state.activeRoute[state.activeRoute.length - 1] ?? state.currentLocationId;
  const extension = expandRouteThroughEdges(tailId, [nodeId], knownEdges);
  if (extension === null) return state;
  const visited = new Set([state.currentLocationId, ...state.activeRoute]);
  if (extension.some((id) => visited.has(id))) return state;
  return { ...state, activeRoute: [...state.activeRoute, ...extension] };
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
  const slot = state.routeSlots[(action as { payload: { slotId: string } }).payload.slotId];
  if (!slot) return state;
  const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds
  );
  // Auto-reverse when the ship is already at the saved route's destination so
  // loading the slot heads back the way it came.
  let route: readonly string[] = slot;
  if (route.length > 0 && state.currentLocationId === route[route.length - 1]) {
    const reversed = new Array<string>(route.length);
    for (let i = 0; i < route.length; i++) reversed[i] = route[route.length - 1 - i];
    route = reversed;
  }
  // Every stop must be known, and every leg must be reachable over known hyperlanes.
  if (!route.every((id) => hasNode(knownNodes, id))) return state;
  const expanded = expandRouteThroughEdges(state.currentLocationId, route, knownEdges);
  if (expanded === null) return state;
  return { ...state, activeRoute: expanded };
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
  };
}

/** Scan the system the ship is currently in (not available mid-hop). */
export function handleScanCurrentSystem(state: GameState): GameState {
  if (state.activeHop !== null) return state;
  return scanSystem(state, state.currentLocationId);
}

export function handleChartFrontierEdge(state: GameState, action: GameAction): GameState {
  const { frontierNodeId } = (action as { payload: { frontierNodeId: string } }).payload;
  return scanSystem(state, frontierNodeId);
}
