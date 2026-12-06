/**
 * Handler functions for orbiting, landing, mining, victory, and route/map
 * phases. Each handler is pure and copy-on-write; route/map actions preserve
 * the underlying `gamePhase`.
 */
import type { GameState, GameAction, MilestoneCounters } from './gameStateMachine.types';
import { GAME_CONSTANTS, TOTAL_CODEX_ELEMENTS } from './constants';
import { getElementBySymbol, type ElementRarity, type PeriodicElement } from '@/lib/game';

// ── Orbiting body ────────────────────────────────────────────────────────────

export function handleStartOrAdvanceScan(state: GameState, action: GameAction): GameState {
  const { bodyId } = (action as { payload: { bodyId: string } }).payload;
  const scanned = state.scannedBodyIds.includes(bodyId)
    ? state.scannedBodyIds
    : [...state.scannedBodyIds, bodyId];
  return { ...state, selectedBodyId: bodyId, scannedBodyIds: scanned, gamePhase: 'ORBITING_BODY' };
}

export function handleApproachLanding(state: GameState): GameState {
  if (!state.selectedBodyId || !state.scannedBodyIds.includes(state.selectedBodyId)) return state;
  return { ...state, gamePhase: 'LANDING_APPROACH' };
}

export function handleBackToSystem(state: GameState): GameState {
  return { ...state, selectedBodyId: null, gamePhase: 'STAR_SYSTEM_HUB' };
}

// ── Landing approach ─────────────────────────────────────────────────────────

export function handleAdvanceLanding(state: GameState, action: GameAction): GameState {
  const safety = (action as { payload: { safety: 'Safe' | 'Unsafe' } }).payload.safety;
  const nextPhase = safety === 'Safe' ? 'LANDED_MINING' : 'UNSAFE_RECOVERY';
  let next: GameState = { ...state, gamePhase: nextPhase };

  // Track safe landings for the First Touchdown achievement.
  if (safety === 'Safe') {
    next = {
      ...next,
      milestones: {
        ...next.milestones,
        safeLandingsCount: next.milestones.safeLandingsCount + 1,
      },
    };
  }

  return next;
}

export function handleAbortLanding(state: GameState): GameState {
  return { ...state, gamePhase: 'ORBITING_BODY' };
}

// ── Unsafe recovery ──────────────────────────────────────────────────────────

export function handleAcceptTowRecovery(state: GameState): GameState {
  return {
    ...state,
    cargo: {},
    currentLocationId: state.lastSpaceportSystemId,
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

export function handleChartFrontierEdge(state: GameState, _action: GameAction): GameState {
  if (state.currentEnergy < GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST) return state;
  return {
    ...state,
    currentEnergy: state.currentEnergy - GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST,
    milestones: {
      ...state.milestones,
      frontierEdgesChartedCount: state.milestones.frontierEdgesChartedCount + 1,
    },
    // Graph expansion (`expandSectorFrontier`) is applied by the shell/map layer
    // which owns the full node/edge graph; this layer charges the energy cost.
  };
}
