/**
 * Handler functions for install-gate, hub, market, transit, and pirate phases.
 * Each handler is pure and copy-on-write.
 */
import type { GameState, GameAction } from './gameStateMachine.types';
import {
  GAME_CONSTANTS,
  PIRATE_EMPTY_HOLD_ENERGY_PENALTY,
  PIRATE_EVASION,
  TOTAL_CODEX_ELEMENTS,
} from './constants';
import { createScopedRng } from './codexNaming';
import { generateUniverseFromSeed } from './universeGenerator';
import { applyArrivalDiscovery, getKnownUniverseSubgraph } from './starMapDiscovery';
import { advanceRouteAfterArrival, isValidAnchoredRoute } from './routeEngine';
import {
  bumpMilestone,
  INITIAL_MILESTONE_COUNTERS,
  isMultiHopRouteCompletion,
  recordArrivalMilestones,
} from './milestoneTracker';
import { advanceMiningTime, withDefaultMiningElement } from './mining';
import { computePirateToll, isAmbushPending } from './pirates';
import { advanceContractsBySeconds } from './gameStateMachine.contracts';
import {
  advanceProbesBySeconds,
  buyProbe,
  DEFAULT_PROBE_INVENTORY,
  dismissProbeNotice,
  launchProbe,
} from './probeEngine';

// ── Phase-independent overlays ───────────────────────────────────────────────

export function toggleSystemMenu(state: GameState): GameState {
  return { ...state, systemMenuOpen: !state.systemMenuOpen };
}

export function toggleDebugConsole(state: GameState): GameState {
  return { ...state, debugConsoleOpen: !state.debugConsoleOpen };
}

/** Derive a fresh, deterministic seed from the current run's seed. */
function deriveFreshSeed(originalSeed: string): string {
  const rng = createScopedRng(`${originalSeed}::reset-new-run`);
  return `run-${Math.floor(rng() * 1_000_000_000).toString(36)}`;
}

export function resetNewRun(state: GameState): GameState {
  const universe = generateUniverseFromSeed(deriveFreshSeed(state.originalSeed));
  return {
    ...state,
    originalSeed: universe.originalSeed,
    universeNodes: universe.universeNodes,
    universeEdges: universe.universeEdges,
    universeBodies: universe.universeBodies,
    revealedNodeIds: universe.revealedNodeIds,
    scannedSystemIds: universe.scannedSystemIds,
    probeChartedEdgeIds: [],
    probes: DEFAULT_PROBE_INVENTORY,
    activeProbes: [],
    latestRetiredProbeNotice: null,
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
    activeContracts: [],
    recentExpiredContracts: [],
    elapsedSeconds: 0,
    milestones: INITIAL_MILESTONE_COUNTERS,
    unlockedAchievementIds: [],
    gamePhase: 'SPACEPORT_WELCOME',
    descentRemainingSeconds: 0,
    scanRemainingSeconds: 0,
    evasionProgress: 0,
    miningProgressSeconds: 0,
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
      probes: DEFAULT_PROBE_INVENTORY,
      activeProbes: [],
      latestRetiredProbeNotice: null,
      activeContracts: [],
      recentExpiredContracts: [],
      elapsedSeconds: 0,
      milestones: INITIAL_MILESTONE_COUNTERS,
      unlockedAchievementIds: [],
    };
  }

  return next;
}

// ── Star system hub ──────────────────────────────────────────────────────────

export function handleSelectBody(state: GameState, action: GameAction): GameState {
  const { bodyId } = (action as { payload: { bodyId: string } }).payload;
  return {
    ...state,
    selectedBodyId: bodyId,
    gamePhase: 'ORBITING_BODY',
    // Start the orbital scan timer for a body that has not been scanned yet;
    // without it the scan never runs and the player is stuck pre-scan.
    scanRemainingSeconds: state.scannedBodyIds.includes(bodyId)
      ? 0
      : GAME_CONSTANTS.BODY_SCAN_DURATION_SECONDS,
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

  // The WHOLE route must be a contiguous chain of hyperlanes inside the
  // known/revealed subgraph, anchored at the current system.
  const toNodeId = state.activeRoute[0];
  const { knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  if (!isValidAnchoredRoute(state.currentLocationId, state.activeRoute, knownEdges)) return state;
  return {
    ...state,
    currentEnergy: state.currentEnergy - firstLegEnergyCost,
    activeHop: {
      fromNodeId: state.currentLocationId,
      toNodeId,
      remainingSeconds: firstLegSeconds,
      totalSeconds: firstLegSeconds,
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
  return { ...state, gamePhase: 'SPACEPORT_WELCOME' };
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
  if (!Number.isFinite(quantity) || quantity <= 0) return state;
  // Negative or non-finite prices would mint credits on BUY / drain them below
  // zero on SELL; reject them outright so credits stay non-negative integers.
  if (!Number.isFinite(price) || price < 0) return state;

  const total = Math.floor(price * quantity);
  let next: GameState = { ...state };

  if (direction === 'BUY') {
    if (state.credits < total) return state;
    next = { ...state, credits: Math.max(0, Math.floor(state.credits - total)) };
    const current = next.cargo[symbol] ?? 0;
    next.cargo = { ...next.cargo, [symbol]: current + quantity };
  } else {
    const current = state.cargo[symbol] ?? 0;
    if (current < quantity) return state;
    next = { ...state, credits: Math.max(0, Math.floor(state.credits + total)) };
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
  next = { ...next, milestones: bumpMilestone(next.milestones, 'tradesCompletedCount') };
  if (!next.endlessMode && next.discoveredElementIds.length >= TOTAL_CODEX_ELEMENTS) {
    return { ...next, gamePhase: 'CODEX_VICTORY' };
  }
  return next;
}

// ── In transit ───────────────────────────────────────────────────────────────

/**
 * Touchdown on a body: a Safe landing enters LANDED_MINING and counts toward First
 * Touchdown; an Unsafe one goes to UNSAFE_RECOVERY and does not.
 */
function touchdown(state: GameState, safe: boolean): GameState {
  if (!safe) return { ...state, gamePhase: 'UNSAFE_RECOVERY' };
  return withDefaultMiningElement({
    ...state,
    gamePhase: 'LANDED_MINING',
    milestones: bumpMilestone(state.milestones, 'safeLandingsCount'),
  });
}

/**
 * Advance the active hop by `elapsedSeconds` of warp time (already clamped to the
 * remaining time by the caller). Warp time accrues on every tick; arrival also
 * records non-Sol visits and multi-hop completion against the pre-arrival route.
 */
function applyTick(
  state: GameState,
  remaining: number,
  hasSpaceport: boolean,
  elapsedSeconds: number
): GameState {
  const hop = state.activeHop;
  if (!hop) return state;
  const milestones = {
    ...state.milestones,
    totalWarpSeconds: state.milestones.totalWarpSeconds + elapsedSeconds,
  };
  if (remaining > 0) {
    return { ...state, activeHop: { ...hop, remainingSeconds: remaining }, milestones };
  }
  return {
    ...state,
    currentLocationId: hop.toNodeId,
    lastSpaceportSystemId: hasSpaceport ? hop.toNodeId : state.lastSpaceportSystemId,
    ...applyArrivalDiscovery(state.universeNodes, state.revealedNodeIds, hop.toNodeId),
    ...advanceRouteAfterArrival(state.activeRoute, state.routeLegsDone),
    activeHop: null,
    ambushTriggeredThisLeg: false,
    gamePhase: hasSpaceport ? 'SPACEPORT_WELCOME' : 'STAR_SYSTEM_HUB',
    milestones: recordArrivalMilestones(
      milestones,
      hop.toNodeId,
      isMultiHopRouteCompletion(state.activeRoute, state.routeLegsDone)
    ),
  };
}

/**
 * Whether the hop's destination has a spaceport: an explicit boolean from the
 * action wins, otherwise it is derived from the universe data. Shared by TICK
 * and TIME_SKIP_CLICK so both arrival paths resolve identically.
 */
function resolveHasSpaceport(state: GameState, toNodeId: string, explicit?: boolean): boolean {
  return explicit ?? Boolean(state.universeNodes[toNodeId]?.hasSpaceport);
}

function timeSkipTransit(state: GameState, skip: number, explicit?: boolean): GameState {
  const hop = state.activeHop;
  if (!hop) return state;
  if (isAmbushPending(state)) return handleTriggerPirateAmbush(state);
  const remaining = Math.max(0, hop.remainingSeconds - skip);
  const elapsed = Math.min(skip, hop.remainingSeconds);
  return applyTick(state, remaining, resolveHasSpaceport(state, hop.toNodeId, explicit), elapsed);
}

function timeSkipLandingApproach(state: GameState, skip: number): GameState {
  if (state.descentRemainingSeconds <= 0) return state;
  const remaining = Math.max(0, state.descentRemainingSeconds - skip);
  let next = { ...state, descentRemainingSeconds: remaining };
  if (remaining <= 0) {
    const bodyId = next.selectedBodyId;
    const safety = bodyId
      ? (next.universeBodies[next.currentLocationId]?.find((b) => b.id === bodyId)?.safety ??
        'Safe')
      : 'Safe';
    next = touchdown({ ...next, descentRemainingSeconds: 0 }, safety === 'Safe');
  }
  return next;
}

function timeSkipOrbitingBody(state: GameState, skip: number): GameState {
  if (state.scanRemainingSeconds <= 0) return state;
  const remaining = Math.max(0, state.scanRemainingSeconds - skip);
  let next = { ...state, scanRemainingSeconds: remaining };
  if (remaining <= 0) {
    const bodyId = next.selectedBodyId;
    if (bodyId && !next.scannedBodyIds.includes(bodyId)) {
      next = { ...next, scannedBodyIds: [...next.scannedBodyIds, bodyId] };
    }
  }
  return next;
}

export function handleTimeSkipClick(state: GameState, action: GameAction): GameState {
  const { comboTier, destinationHasSpaceport } = (
    action as { payload: { comboTier: number; destinationHasSpaceport?: boolean } }
  ).payload;
  const skip = Math.floor(Math.pow(GAME_CONSTANTS.CLICKER_COMBO_BASE, comboTier));

  let next: GameState = state;

  switch (next.gamePhase) {
    case 'IN_TRANSIT':
      next = timeSkipTransit(next, skip, destinationHasSpaceport);
      break;
    case 'LANDING_APPROACH':
      next = timeSkipLandingApproach(next, skip);
      break;
    case 'ORBITING_BODY':
      next = timeSkipOrbitingBody(next, skip);
      break;
    case 'LANDED_MINING':
      next = advanceMiningTime(next, skip);
      break;
    case 'PIRATE_ENCOUNTER': // the ambush is fought with EVASIVE_MANEUVERS, not time-skips
    case 'STAR_SYSTEM_HUB':
    case 'SPACEPORT_WELCOME':
    case 'SPACEPORT_MARKET':
    case 'SPACEPORT_JOB_BOARD':
    case 'UNSAFE_RECOVERY':
    case 'PIRATE_LOSS':
    case 'CODEX_VICTORY':
    case 'INSTALL_GATE':
      break;
  }

  // Contracts and probes only age when the skip actually moved a phase timer.
  return next === state
    ? state
    : advanceContractsBySeconds(advanceProbesBySeconds(next, skip), skip);
}

export function handleCancelHop(state: GameState): GameState {
  const hop = state.activeHop;
  if (!hop) return state;
  // Emergency drop always returns to the origin (never the target). Leg energy
  // is kept (spent), the route is cleared.
  return {
    ...state,
    currentLocationId: hop.fromNodeId,
    ...applyArrivalDiscovery(state.universeNodes, state.revealedNodeIds, hop.fromNodeId),
    activeRoute: [],
    activeHop: null,
    ambushTriggeredThisLeg: false,
    evasionProgress: 0,
    gamePhase: 'STAR_SYSTEM_HUB',
  };
}

export function handleTriggerPirateAmbush(state: GameState): GameState {
  const hop = state.activeHop;
  if (!hop) return state;
  // Sol is pirate-immune; an ambush can only fire once per leg.
  if (hop.fromNodeId === 'sol') return state;
  if (state.ambushTriggeredThisLeg) return state;
  return {
    ...state,
    ambushTriggeredThisLeg: true,
    gamePhase: 'PIRATE_ENCOUNTER',
    evasionProgress: PIRATE_EVASION.START,
  };
}

// ── Pirate encounter ─────────────────────────────────────────────────────────

/** Meter points one Evasive Maneuvers tap adds: the base gain plus a capped combo bonus. */
function evasionTapGain(comboTier: number): number {
  const tier = Math.min(Math.max(0, comboTier), PIRATE_EVASION.MAX_COMBO_TIER);
  return PIRATE_EVASION.TAP_GAIN * (1 + tier * PIRATE_EVASION.COMBO_BONUS_PER_TIER);
}

/**
 * One player tap in the ambush tug-of-war. Reaching 100 breaks free: the hop resumes
 * and the evaded-pirates milestone counts. Taps outside an ambush are ignored.
 */
export function handleEvasiveManeuvers(state: GameState, action: GameAction): GameState {
  if (state.gamePhase !== 'PIRATE_ENCOUNTER') return state;
  const { comboTier } = (action as Extract<GameAction, { type: 'EVASIVE_MANEUVERS' }>).payload;
  const progress = Math.min(100, state.evasionProgress + evasionTapGain(comboTier));
  if (progress < 100) return { ...state, evasionProgress: progress };
  return {
    ...state,
    gamePhase: 'IN_TRANSIT',
    evasionProgress: 0,
    milestones: bumpMilestone(state.milestones, 'piratesEvadedCount'),
  };
}

export function handlePirateBreach(state: GameState): GameState {
  return { ...state, gamePhase: 'PIRATE_LOSS', evasionProgress: 0 };
}

// ── Pirate loss ──────────────────────────────────────────────────────────────

export function handleAcknowledgePirateLoss(state: GameState, action: GameAction): GameState {
  const { stolenCargo, destinationHasSpaceport } = (
    action as {
      payload: {
        stolenCargo?: Readonly<Record<string, number>>;
        destinationHasSpaceport?: boolean;
      };
    }
  ).payload;
  const next: GameState = { ...state };

  const totalUnits = Object.values(state.cargo).reduce((sum, qty) => sum + qty, 0);
  if (totalUnits > 0) {
    const nextCargo = { ...state.cargo };
    for (const [symbol, units] of Object.entries(stolenCargo ?? computePirateToll(state.cargo))) {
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
  if (!hop) {
    // No leg to resume: never strand the player in IN_TRANSIT without a hop.
    return {
      ...next,
      ambushTriggeredThisLeg: false,
      evasionProgress: 0,
      lastSpaceportSystemId: destinationHasSpaceport
        ? state.currentLocationId
        : state.lastSpaceportSystemId,
      gamePhase: destinationHasSpaceport ? 'SPACEPORT_WELCOME' : 'STAR_SYSTEM_HUB',
    };
  }
  if (hop.remainingSeconds <= 0) {
    return {
      ...next,
      currentLocationId: hop.toNodeId,
      lastSpaceportSystemId: destinationHasSpaceport ? hop.toNodeId : state.lastSpaceportSystemId,
      ...applyArrivalDiscovery(state.universeNodes, state.revealedNodeIds, hop.toNodeId),
      ...advanceRouteAfterArrival(state.activeRoute, state.routeLegsDone),
      activeHop: null,
      ambushTriggeredThisLeg: false,
      gamePhase: destinationHasSpaceport ? 'SPACEPORT_WELCOME' : 'STAR_SYSTEM_HUB',
    };
  }
  return { ...next, gamePhase: 'IN_TRANSIT' };
}

// ── Centralized tick handler ──────────────────────────────────────────────────
// Handles all time-based progression across phases:
// - IN_TRANSIT: warp hop countdown, ambush trigger check
// - ORBITING_BODY: scan countdown
// - LANDING_APPROACH: descent countdown
// - PIRATE_ENCOUNTER: ambush evasion tug-of-war (pirate pressure drains the meter)
// - All phases: passive solar energy regeneration

function applySolarRegen(state: GameState, deltaSeconds: number): GameState {
  const regenPerSecond = GAME_CONSTANTS.PASSIVE_SOLAR_REGEN_PER_MIN / 60;
  const energyRegen = deltaSeconds * regenPerSecond;
  if (energyRegen <= 0) return state;
  return {
    ...state,
    currentEnergy: Math.min(state.maxEnergy, state.currentEnergy + energyRegen),
  };
}

function tickTransit(state: GameState, deltaSeconds: number, explicit?: boolean): GameState {
  const hop = state.activeHop;
  if (!hop) return state;
  // A pirated lane ambushes before any of this tick's travel time is applied.
  if (isAmbushPending(state)) return handleTriggerPirateAmbush(state);
  const remaining = Math.max(0, hop.remainingSeconds - deltaSeconds);
  const elapsed = Math.min(deltaSeconds, hop.remainingSeconds);
  return applyTick(state, remaining, resolveHasSpaceport(state, hop.toNodeId, explicit), elapsed);
}

function tickOrbitingBody(state: GameState, deltaSeconds: number): GameState {
  if (state.scanRemainingSeconds <= 0) return state;
  const remaining = Math.max(0, state.scanRemainingSeconds - deltaSeconds);
  let next = { ...state, scanRemainingSeconds: remaining };
  if (remaining <= 0) {
    const bodyId = next.selectedBodyId;
    if (bodyId && !next.scannedBodyIds.includes(bodyId)) {
      next = { ...next, scannedBodyIds: [...next.scannedBodyIds, bodyId] };
    }
  }
  return next;
}

function tickLandingApproach(state: GameState, deltaSeconds: number): GameState {
  if (state.descentRemainingSeconds <= 0) return state;
  const remaining = Math.max(0, state.descentRemainingSeconds - deltaSeconds);
  let next = { ...state, descentRemainingSeconds: remaining };
  if (remaining <= 0) {
    const bodyId = next.selectedBodyId;
    const safety = bodyId
      ? (next.universeBodies[next.currentLocationId]?.find((b) => b.id === bodyId)?.safety ??
        'Safe')
      : 'Safe';
    next = touchdown(next, safety === 'Safe');
  }
  return next;
}

function tickPirateEncounter(state: GameState, deltaSeconds: number): GameState {
  const progress = Math.max(
    0,
    state.evasionProgress - PIRATE_EVASION.PRESSURE_PER_SECOND * deltaSeconds
  );
  if (progress > 0) return { ...state, evasionProgress: progress };
  return { ...state, evasionProgress: 0, gamePhase: 'PIRATE_LOSS' };
}

export function handleTick(state: GameState, action: GameAction): GameState {
  const { deltaSeconds, destinationHasSpaceport } = (
    action as {
      payload: { deltaMs: number; deltaSeconds: number; destinationHasSpaceport?: boolean };
    }
  ).payload;
  if (deltaSeconds <= 0) return state;

  let next = applySolarRegen(state, deltaSeconds);

  // Phase-specific tick handling
  switch (next.gamePhase) {
    case 'IN_TRANSIT':
      next = tickTransit(next, deltaSeconds, destinationHasSpaceport);
      break;
    case 'ORBITING_BODY':
      next = tickOrbitingBody(next, deltaSeconds);
      break;
    case 'LANDING_APPROACH':
      next = tickLandingApproach(next, deltaSeconds);
      break;
    case 'PIRATE_ENCOUNTER':
      next = tickPirateEncounter(next, deltaSeconds);
      break;
    case 'LANDED_MINING':
      next = advanceMiningTime(next, deltaSeconds);
      break;
    case 'STAR_SYSTEM_HUB':
    case 'SPACEPORT_WELCOME':
    case 'SPACEPORT_MARKET':
    case 'SPACEPORT_JOB_BOARD':
    case 'UNSAFE_RECOVERY':
    case 'PIRATE_LOSS':
    case 'CODEX_VICTORY':
    case 'INSTALL_GATE':
      // No phase-specific tick logic needed
      break;
  }

  return advanceContractsBySeconds(advanceProbesBySeconds(next, deltaSeconds), deltaSeconds);
}

// ── Unmanned probes ──────────────────────────────────────────────────────────

export function handleBuyProbe(state: GameState, action: GameAction): GameState {
  const { tierId } = (action as Extract<GameAction, { type: 'BUY_PROBE' }>).payload;
  return buyProbe(state, tierId);
}

export function handleLaunchProbe(state: GameState, action: GameAction): GameState {
  const { tierId, direction } = (action as Extract<GameAction, { type: 'LAUNCH_PROBE' }>).payload;
  return launchProbe(state, tierId, direction);
}

export function handleDismissProbeNotice(state: GameState): GameState {
  return dismissProbeNotice(state);
}
