/**
 * Handler functions for orbiting, landing, mining, victory, and route/map
 * phases. Each handler is pure and copy-on-write; route/map actions preserve
 * the underlying `gamePhase`.
 */
import type { GameState, GameAction } from './gameStateMachine.types';
import { GAME_CONSTANTS, TOTAL_CODEX_ELEMENTS } from './constants';
import { revealAroundNode } from './universeGenerator';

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
    revealedNodeIds: revealAroundNode(
      state.revealedNodeIds,
      state.lastSpaceportSystemId,
      state.universeEdges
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

export function handlePlotRouteNode(state: GameState, action: GameAction): GameState {
  const { nodeId } = (action as { payload: { nodeId: string } }).payload;
  if (state.activeRoute.includes(nodeId)) return state;
  return { ...state, activeRoute: [...state.activeRoute, nodeId] };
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
  // Auto-reverse when the ship is already at the saved route's destination so
  // loading the slot heads back the way it came.
  let route: readonly string[] = slot;
  if (route.length > 0 && state.currentLocationId === route[route.length - 1]) {
    const reversed = new Array<string>(route.length);
    for (let i = 0; i < route.length; i++) reversed[i] = route[route.length - 1 - i];
    route = reversed;
  }
  return { ...state, activeRoute: [...route] };
}

export function handleChartFrontierEdge(state: GameState, action: GameAction): GameState {
  const { frontierNodeId } = (action as { payload: { frontierNodeId: string } }).payload;
  // Own-property check: ids like 'constructor' must not resolve via the prototype.
  if (!Object.prototype.hasOwnProperty.call(state.universeNodes, frontierNodeId)) return state;
  if (state.currentEnergy < GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST) return state;
  return {
    ...state,
    currentEnergy: state.currentEnergy - GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST,
    // Charting uncovers the charted system and its immediate 1-hop neighbors.
    // The full graph already lives in `universeNodes`/`universeEdges`.
    revealedNodeIds: revealAroundNode(state.revealedNodeIds, frontierNodeId, state.universeEdges),
  };
}
