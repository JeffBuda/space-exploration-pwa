/**
 * Handler functions for install-gate, hub, market, transit, and pirate phases.
 * Each handler is pure and copy-on-write.
 */
import {
  INITIAL_MILESTONE_COUNTERS,
  type GameState,
  type GameAction,
  type MilestoneCounters,
} from './gameStateMachine.types';
import {
  GAME_CONSTANTS,
  PIRATE_EMPTY_HOLD_ENERGY_PENALTY,
  TOTAL_CODEX_ELEMENTS,
} from './constants';

// ── Phase-independent overlays ───────────────────────────────────────────────

export function toggleSystemMenu(state: GameState): GameState {
  return { ...state, systemMenuOpen: !state.systemMenuOpen };
}

export function toggleDebugConsole(state: GameState): GameState {
  return { ...state, debugConsoleOpen: !state.debugConsoleOpen };
}

export function resetNewRun(state: GameState): GameState {
  return {
    ...state,
    credits: GAME_CONSTANTS.INITIAL_CREDITS,
    currentEnergy: GAME_CONSTANTS.INITIAL_ENERGY,
    cargo: {},
    discoveredElementIds: [],
    endlessMode: false,
    activeRoute: [],
    activeHop: null,
    selectedBodyId: null,
    miningElement: null,
    ambushTriggeredThisLeg: false,
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    scannedBodyIds: [],
    routeSlots: {},
    gamePhase: 'SPACEPORT_WELCOME',
    milestones: INITIAL_MILESTONE_COUNTERS,
    unlockedAchievementIds: [],
  };
}

// ── Install gate ─────────────────────────────────────────────────────────────

export function handleCompleteInstall(state: GameState, action: GameAction): GameState {
  const { isStandalone, existingRun } = (
    action as { payload: { isStandalone: boolean; existingRun: boolean } }
  ).payload;
  if (!isStandalone) return state;

  let next: GameState = {
    ...state,
    gamePhase: existingRun ? 'STAR_SYSTEM_HUB' : 'SPACEPORT_WELCOME',
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    activeRoute: [],
    activeHop: null,
    selectedBodyId: null,
    ambushTriggeredThisLeg: false,
    systemMenuOpen: false,
    debugConsoleOpen: false,
  };

  if (!existingRun) {
    next = {
      ...next,
      credits: GAME_CONSTANTS.INITIAL_CREDITS,
      currentEnergy: GAME_CONSTANTS.INITIAL_ENERGY,
      cargo: {},
      discoveredElementIds: [],
      endlessMode: false,
      scannedBodyIds: [],
      routeSlots: {},
      milestones: INITIAL_MILESTONE_COUNTERS,
      unlockedAchievementIds: [],
    };
  }

  return next;
}

// ── Star system hub ──────────────────────────────────────────────────────────

export function handleSelectBody(state: GameState, action: GameAction): GameState {
  return {
    ...state,
    selectedBodyId: (action as { payload: { bodyId: string } }).payload.bodyId,
    gamePhase: 'ORBITING_BODY',
  };
}

export function handleEnterSpaceport(state: GameState, action: GameAction): GameState {
  const { hasSpaceport } = (action as { payload: { hasSpaceport: boolean } }).payload;
  if (!hasSpaceport) return state;
  if (state.gamePhase !== 'STAR_SYSTEM_HUB') return state;
  return { ...state, gamePhase: 'SPACEPORT_WELCOME' };
}

export function handleEngageWarp(state: GameState, action: GameAction): GameState {
  const { firstLegEnergyCost, firstLegSeconds } = (
    action as { payload: { firstLegEnergyCost: number; firstLegSeconds: number } }
  ).payload;
  if (state.gamePhase !== 'STAR_SYSTEM_HUB' && state.gamePhase !== 'SPACEPORT_WELCOME')
    return state;
  if (state.activeRoute.length === 0) return state;
  if (!(firstLegEnergyCost > 0)) return state;
  if (state.currentEnergy < firstLegEnergyCost) return state;

  const toNodeId = state.activeRoute[0];
  return {
    ...state,
    currentEnergy: state.currentEnergy - firstLegEnergyCost,
    activeHop: {
      fromNodeId: state.currentLocationId,
      toNodeId,
      remainingSeconds: firstLegSeconds,
      energyCost: firstLegEnergyCost,
    },
    gamePhase: 'IN_TRANSIT',
  };
}

// ── Spaceport welcome ────────────────────────────────────────────────────────

export function handleEnterMarket(state: GameState): GameState {
  return { ...state, gamePhase: 'SPACEPORT_MARKET' };
}

export function handleUndockToOrbit(state: GameState): GameState {
  return { ...state, gamePhase: 'STAR_SYSTEM_HUB' };
}

export function handleLeaveMarket(state: GameState): GameState {
  return { ...state, gamePhase: 'STAR_SYSTEM_HUB' };
}

// ── Spaceport market ─────────────────────────────────────────────────────────

export function handleExecuteTrade(state: GameState, action: GameAction): GameState {
  const { direction, symbol, quantity, price, atomicNumber } = (
    action as {
      payload: {
        direction: 'BUY' | 'SELL';
        symbol: string;
        quantity: number;
        price: number;
        atomicNumber: number;
      };
    }
  ).payload;
  if (quantity <= 0) return state;

  const total = Math.floor(price * quantity);
  let next: GameState = { ...state };

  if (direction === 'BUY') {
    if (state.credits < total) return state;
    next = { ...state, credits: Math.floor(state.credits - total) };
    const current = next.cargo[symbol] ?? 0;
    next.cargo = { ...next.cargo, [symbol]: current + quantity };
  } else {
    const current = state.cargo[symbol] ?? 0;
    if (current < quantity) return state;
    next = { ...state, credits: Math.floor(state.credits + total) };
    const nextCargo = { ...next.cargo };
    const remaining = current - quantity;
    if (remaining === 0) {
      delete nextCargo[symbol];
    } else {
      nextCargo[symbol] = remaining;
    }
    next.cargo = nextCargo;
  }

  // Log discovery on buy; promote to victory when the codex completes.
  if (direction === 'BUY' && !next.discoveredElementIds.includes(atomicNumber)) {
    next.discoveredElementIds = [...next.discoveredElementIds, atomicNumber];
  }

  // Track trade completion for achievements.
  next = {
    ...next,
    milestones: {
      ...next.milestones,
      tradesCompletedCount: next.milestones.tradesCompletedCount + 1,
    },
  };

  if (!next.endlessMode && next.discoveredElementIds.length >= TOTAL_CODEX_ELEMENTS) {
    return { ...next, gamePhase: 'CODEX_VICTORY' };
  }
  return next;
}

// ── In transit ───────────────────────────────────────────────────────────────

function applyTick(
  state: GameState,
  remaining: number,
  hasSpaceport: boolean,
  elapsedSeconds: number
): GameState {
  const hop = state.activeHop;
  if (!hop) return state;

  // Accumulate warp seconds for the Deep Space Voyager achievement.
  const nextMilestones: MilestoneCounters = {
    ...state.milestones,
    totalWarpSeconds: state.milestones.totalWarpSeconds + elapsedSeconds,
    // Mark visitedNonSolSystem when arriving at a non-Sol system.
    visitedNonSolSystem: state.milestones.visitedNonSolSystem || hop.toNodeId !== 'sol',
  };

  if (remaining > 0) {
    return {
      ...state,
      activeHop: { ...hop, remainingSeconds: remaining },
      milestones: nextMilestones,
    };
  }

  // Hop completed — check if this was part of a multi-hop route (2+ legs originally).
  const wasMultiHop = state.activeRoute.length >= 2;
  const nextRoute = state.activeRoute.slice(1);
  const nextMultiHopCompleted = state.milestones.multiHopCompleted || wasMultiHop;

  return {
    ...state,
    currentLocationId: hop.toNodeId,
    activeRoute: nextRoute,
    activeHop: null,
    ambushTriggeredThisLeg: false,
    gamePhase: hasSpaceport ? 'SPACEPORT_WELCOME' : 'STAR_SYSTEM_HUB',
    milestones: {
      ...nextMilestones,
      multiHopCompleted: nextMultiHopCompleted,
    },
  };
}

export function handleTickTransit(state: GameState, action: GameAction): GameState {
  const { seconds, destinationHasSpaceport } = (
    action as { payload: { seconds: number; destinationHasSpaceport?: boolean } }
  ).payload;
  const hop = state.activeHop;
  if (!hop) return state;
  const elapsed = Math.min(seconds, hop.remainingSeconds);
  return applyTick(
    state,
    Math.max(0, hop.remainingSeconds - seconds),
    destinationHasSpaceport ?? false,
    elapsed
  );
}

export function handleTimeSkipClick(state: GameState, action: GameAction): GameState {
  const skip = Math.floor(
    Math.pow(
      GAME_CONSTANTS.CLICKER_COMBO_BASE,
      (action as { payload: { comboTier: number } }).payload.comboTier
    )
  );
  const hop = state.activeHop;
  if (!hop) return state;
  const elapsed = Math.min(skip, hop.remainingSeconds);
  return applyTick(state, Math.max(0, hop.remainingSeconds - skip), false, elapsed);
}

export function handleCancelHop(state: GameState): GameState {
  const hop = state.activeHop;
  if (!hop) return state;
  // Emergency drop always returns to the origin (never the target). Leg energy
  // is kept (spent), the route is cleared.
  return {
    ...state,
    currentLocationId: hop.fromNodeId,
    activeRoute: [],
    activeHop: null,
    ambushTriggeredThisLeg: false,
    gamePhase: 'STAR_SYSTEM_HUB',
  };
}

export function handleTriggerPirateAmbush(state: GameState): GameState {
  const hop = state.activeHop;
  if (!hop) return state;
  // Sol is pirate-immune; an ambush can only fire once per leg.
  if (hop.fromNodeId === 'sol') return state;
  if (state.ambushTriggeredThisLeg) return state;
  return { ...state, ambushTriggeredThisLeg: true, gamePhase: 'PIRATE_ENCOUNTER' };
}

// ── Pirate encounter ─────────────────────────────────────────────────────────

export function handleEvadePulse(state: GameState, action: GameAction): GameState {
  const evaded = (action as { payload: { evaded: boolean } }).payload.evaded;
  if (evaded) {
    return {
      ...state,
      gamePhase: 'IN_TRANSIT',
      milestones: {
        ...state.milestones,
        piratesEvadedCount: state.milestones.piratesEvadedCount + 1,
      },
    };
  }
  return { ...state, gamePhase: 'PIRATE_LOSS' };
}

export function handlePirateBreach(state: GameState): GameState {
  return { ...state, gamePhase: 'PIRATE_LOSS' };
}

// ── Pirate loss ──────────────────────────────────────────────────────────────

export function handleAcknowledgePirateLoss(state: GameState, action: GameAction): GameState {
  const { stolenCargo, destinationHasSpaceport } = (
    action as {
      payload: { stolenCargo: Readonly<Record<string, number>>; destinationHasSpaceport?: boolean };
    }
  ).payload;
  const next: GameState = { ...state };

  const totalUnits = Object.values(state.cargo).reduce((sum, qty) => sum + qty, 0);
  if (totalUnits > 0) {
    const nextCargo = { ...state.cargo };
    for (const [symbol, units] of Object.entries(stolenCargo)) {
      const current = nextCargo[symbol] ?? 0;
      const remaining = Math.max(0, current - units);
      if (remaining === 0) {
        delete nextCargo[symbol];
      } else {
        nextCargo[symbol] = remaining;
      }
    }
    next.cargo = nextCargo;
  } else {
    // Empty hold → thruster-damage energy penalty, clamped at 0.
    next.currentEnergy = Math.max(0, state.currentEnergy - PIRATE_EMPTY_HOLD_ENERGY_PENALTY);
  }

  const hop = state.activeHop;
  if (hop && hop.remainingSeconds <= 0) {
    return {
      ...next,
      currentLocationId: hop.toNodeId,
      activeRoute: state.activeRoute.slice(1),
      activeHop: null,
      ambushTriggeredThisLeg: false,
      gamePhase: destinationHasSpaceport ? 'SPACEPORT_WELCOME' : 'STAR_SYSTEM_HUB',
    };
  }
  return { ...next, gamePhase: 'IN_TRANSIT' };
}
