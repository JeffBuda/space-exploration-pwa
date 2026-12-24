/**
 * Handlers for transit, time-skip, and the pirate-encounter phases.
 * Each handler is pure and copy-on-write.
 */
import { lookup, omitKey } from '@/lib/records';
import type { EngineEnv } from './engineEnv';
import type { GameState, GameAction } from './gameStateMachine.types';
import { PIRATE_EMPTY_HOLD_ENERGY_PENALTY } from './constants';
import { skipSecondsForTier } from './tapCombo';
import { beginForTrigger, failActiveMinigame } from './gameStateMachine.minigames';
import { applyArrivalDiscovery } from './starMapDiscovery';
import { legsDoneAfterArrival } from './routeEngine';
import { autoLoadSavedCourse } from './savedCourse';
import { isMultiHopRouteCompletion, recordArrivalMilestones } from './milestoneTracker';
import { advanceMiningTime } from './mining';
import { computePirateToll, isAmbushPending } from './pirates';
import { advanceContractsBySeconds } from './gameStateMachine.contracts';
import { advanceProbesBySeconds } from './probeEngine';
import { learnAmbush, learnHopCompleted } from './laneIntel';
import { applyDockingFee, recordSystemVisit } from './financials';
import { advanceColonyBuild } from './colony';
import { advanceFleetAndEconomy } from './fleetEconomy';

// ── In transit ───────────────────────────────────────────────────────────────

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
  const visited = recordSystemVisit(state, hop.toNodeId);
  const arrived = learnHopCompleted(
    {
      ...visited,
      currentLocationId: hop.toNodeId,
      lastSpaceportSystemId: hasSpaceport ? hop.toNodeId : state.lastSpaceportSystemId,
      ...applyArrivalDiscovery(state.universeNodes, state.revealedNodeIds, hop.toNodeId),
      routeLegsDone: legsDoneAfterArrival(state.activeRoute, state.routeLegsDone),
      activeHop: null,
      ambushTriggeredThisLeg: false,
      gamePhase: hasSpaceport ? 'SPACEPORT_WELCOME' : 'STAR_SYSTEM_HUB',
      milestones: recordArrivalMilestones(
        milestones,
        hop.toNodeId,
        isMultiHopRouteCompletion(state.activeRoute, state.routeLegsDone)
      ),
    },
    hop
  );
  const docked = hasSpaceport
    ? applyDockingFee(arrived, hop.toNodeId, state.elapsedSeconds + elapsedSeconds)
    : arrived;
  return autoLoadSavedCourse(docked);
}

/**
 * Whether a system has a spaceport, read from the universe and never from an action
 * payload. Shared by TICK, TIME_SKIP_CLICK, ENTER_SPACEPORT and ACKNOWLEDGE_PIRATE_LOSS
 * so every arrival and docking path resolves identically.
 */
export function resolveHasSpaceport(state: GameState, nodeId: string): boolean {
  return Boolean(lookup(state.universeNodes, nodeId)?.hasSpaceport);
}

function timeSkipTransit(env: EngineEnv, state: GameState, skip: number): GameState {
  const hop = state.activeHop;
  if (!hop) return state;
  if (isAmbushPending(state)) return handleTriggerPirateAmbush(env, state);
  const remaining = Math.max(0, hop.remainingSeconds - skip);
  const elapsed = Math.min(skip, hop.remainingSeconds);
  return applyTick(state, remaining, resolveHasSpaceport(state, hop.toNodeId), elapsed);
}

export function handleTimeSkipClick(
  env: EngineEnv,
  state: GameState,
  action: GameAction
): GameState {
  const { comboTier } = (action as { payload: { comboTier: number } }).payload;
  const skip = skipSecondsForTier(comboTier);

  const next =
    state.gamePhase === 'IN_TRANSIT'
      ? timeSkipTransit(env, state, skip)
      : state.gamePhase === 'LANDED_MINING'
        ? advanceMiningTime(state, skip)
        : advanceColonyBuild(state, skip);

  // Contracts, probes and the hourly economy only age when the skip actually moved a timer.
  if (next === state) return state;
  const billed = advanceFleetAndEconomy(advanceProbesBySeconds(next, skip), env.hackBotTurns, skip);
  return advanceContractsBySeconds(billed.state, skip);
}

export function handleTriggerPirateAmbush(env: EngineEnv, state: GameState): GameState {
  const hop = state.activeHop;
  if (state.gamePhase !== 'IN_TRANSIT' || !hop) return state;
  // Sol is pirate-immune; an ambush can only fire once per leg.
  if (hop.fromNodeId === 'sol') return state;
  if (state.ambushTriggeredThisLeg) return state;
  return beginForTrigger(
    env,
    learnAmbush({ ...state, ambushTriggeredThisLeg: true }, hop),
    'LANE_AMBUSH'
  );
}

// ── Pirate encounter ─────────────────────────────────────────────────────────

export function handlePirateBreach(env: EngineEnv, state: GameState): GameState {
  return failActiveMinigame(env, state);
}

// ── Pirate loss ──────────────────────────────────────────────────────────────

export function handleAcknowledgePirateLoss(state: GameState, _action: GameAction): GameState {
  // Pirate loss is only resolvable from the PIRATE_LOSS phase: refuse, by returning
  // state unchanged, in every other phase. The client payload is never authoritative.
  if (state.gamePhase !== 'PIRATE_LOSS') return state;

  // Whether the destination has a spaceport is read from the universe, never from the
  // action payload. The client's `stolenCargo` claim is likewise ignored: the server
  // always applies the engine-computed toll, so a hostile or empty claim can neither
  // skip the toll nor mint free cargo.
  const totalUnits = Object.values(state.cargo).reduce((sum, qty) => sum + qty, 0);
  const updatedCargo =
    totalUnits > 0
      ? Object.entries(computePirateToll(state.cargo)).reduce((acc, [symbol, units]) => {
          const current = acc[symbol] ?? 0;
          const remaining = Math.max(0, current - units);
          return remaining === 0 ? omitKey(acc, symbol) : { ...acc, [symbol]: remaining };
        }, state.cargo)
      : state.cargo;

  const result: GameState =
    totalUnits === 0
      ? {
          ...state,
          currentEnergy: Math.max(0, state.currentEnergy - PIRATE_EMPTY_HOLD_ENERGY_PENALTY),
        }
      : { ...state, cargo: updatedCargo };

  const hop = state.activeHop;
  const destinationHasSpaceport =
    hop !== null
      ? resolveHasSpaceport(state, hop.toNodeId)
      : resolveHasSpaceport(state, state.currentLocationId);
  if (!hop) {
    // No leg to resume: never strand the player in IN_TRANSIT without a hop.
    const recovered: GameState = {
      ...result,
      ambushTriggeredThisLeg: false,
      lastSpaceportSystemId: destinationHasSpaceport
        ? state.currentLocationId
        : state.lastSpaceportSystemId,
      gamePhase: destinationHasSpaceport ? 'SPACEPORT_WELCOME' : 'STAR_SYSTEM_HUB',
    };
    return destinationHasSpaceport
      ? applyDockingFee(recovered, state.currentLocationId)
      : recovered;
  }
  if (hop.remainingSeconds <= 0) {
    const arrived = recordSystemVisit(
      {
        ...result,
        currentLocationId: hop.toNodeId,
        lastSpaceportSystemId: destinationHasSpaceport ? hop.toNodeId : state.lastSpaceportSystemId,
        ...applyArrivalDiscovery(state.universeNodes, state.revealedNodeIds, hop.toNodeId),
        routeLegsDone: legsDoneAfterArrival(state.activeRoute, state.routeLegsDone),
        activeHop: null,
        ambushTriggeredThisLeg: false,
        gamePhase: destinationHasSpaceport ? 'SPACEPORT_WELCOME' : 'STAR_SYSTEM_HUB',
      },
      hop.toNodeId
    );
    return autoLoadSavedCourse(
      destinationHasSpaceport ? applyDockingFee(arrived, hop.toNodeId) : arrived
    );
  }
  return { ...result, gamePhase: 'IN_TRANSIT' };
}
