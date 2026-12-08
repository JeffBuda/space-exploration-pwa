/**
 * Handlers for transit, time-skip, and the pirate-encounter phases.
 * Each handler is pure and copy-on-write.
 */
import { lookup, omitKey } from '@/lib/records';
import type { GameState, GameAction } from './gameStateMachine.types';
import { PIRATE_EMPTY_HOLD_ENERGY_PENALTY } from './constants';
import { skipSecondsForTier } from './tapCombo';
import { beginMinigame, failActiveMinigame } from './gameStateMachine.minigames';
import { applyArrivalDiscovery } from './starMapDiscovery';
import { advanceRouteAfterArrival } from './routeEngine';
import {
  bumpMilestone,
  isMultiHopRouteCompletion,
  recordArrivalMilestones,
} from './milestoneTracker';
import { advanceMiningTime, withDefaultMiningElement } from './mining';
import { computePirateToll, isAmbushPending } from './pirates';
import { advanceContractsBySeconds } from './gameStateMachine.contracts';
import { advanceProbesBySeconds } from './probeEngine';

// ── In transit ───────────────────────────────────────────────────────────────

/**
 * Touchdown on a body: a Safe landing enters LANDED_MINING and counts toward First
 * Touchdown; an Unsafe one goes to UNSAFE_RECOVERY and does not.
 */
export function touchdown(state: GameState, safe: boolean): GameState {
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
export function applyTick(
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
export function resolveHasSpaceport(
  state: GameState,
  toNodeId: string,
  explicit?: boolean
): boolean {
  return explicit ?? Boolean(lookup(state.universeNodes, toNodeId)?.hasSpaceport);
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
      ? (lookup(next.universeBodies, next.currentLocationId)?.find((b) => b.id === bodyId)
          ?.safety ?? 'Safe')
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
  const skip = skipSecondsForTier(comboTier);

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
    case 'PIRATE_ENCOUNTER': // the ambush is fought with the jammer, not time-skips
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
    minigames: { ...state.minigames, active: null },
    gamePhase: 'STAR_SYSTEM_HUB',
  };
}

export function handleTriggerPirateAmbush(state: GameState): GameState {
  const hop = state.activeHop;
  if (!hop) return state;
  // Sol is pirate-immune; an ambush can only fire once per leg.
  if (hop.fromNodeId === 'sol') return state;
  if (state.ambushTriggeredThisLeg) return state;
  return beginMinigame({ ...state, ambushTriggeredThisLeg: true }, 'SIGNAL_JAMMER');
}

// ── Pirate encounter ─────────────────────────────────────────────────────────

export function handlePirateBreach(state: GameState): GameState {
  return failActiveMinigame(state);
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
    let nextCargo: GameState['cargo'] = state.cargo;
    for (const [symbol, units] of Object.entries(stolenCargo ?? computePirateToll(state.cargo))) {
      const current = nextCargo[symbol] ?? 0;
      const remaining = Math.max(0, current - units);
      nextCargo =
        remaining === 0 ? omitKey(nextCargo, symbol) : { ...nextCargo, [symbol]: remaining };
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
