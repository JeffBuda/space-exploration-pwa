/**
 * Handler functions for install-gate, hub, market, transit, and pirate phases.
 * Each handler is pure and copy-on-write.
 */
import { lookup, omitKey } from '@/lib/records';
import type { GameState, GameAction } from './gameStateMachine.types';
import { canEngageWarp } from './actionRules';
import { INITIAL_PYBOT_SLICE } from './gameStateMachine.pybot';
import { GAME_CONSTANTS, MAX_TICK_SECONDS, TOTAL_CODEX_ELEMENTS } from './constants';
import { createScopedRng } from './codexNaming';
import { generateUniverseFromSeed } from './universeGenerator';
import { generatePortMarkets, marketAt } from './portMarkets';
import { INITIAL_TUTORIAL } from './tutorialState';
import { getKnownUniverseSubgraph } from './starMapDiscovery';
import { computeRouteSummary, isValidAnchoredRoute } from './routeEngine';
import { bumpMilestone, INITIAL_MILESTONE_COUNTERS } from './milestoneTracker';
import { advanceMiningTime } from './mining';
import { acknowledgeDiscovery, recordDiscovery } from './discovery';
import { countDown } from './clock';
import { isAmbushPending } from './pirates';
import type { EngineEnv } from './engineEnv';
import { INITIAL_DEBUG } from './gameStateMachine.minigameDebug';
import { INITIAL_MINIGAMES } from './gameStateMachine.minigames';
import { advanceContractsBySeconds } from './gameStateMachine.contracts';
import {
  applyTick,
  handleTriggerPirateAmbush,
  resolveHasSpaceport,
} from './gameStateMachine.transit';
import { advanceColonyBuild } from './colony';
import { advanceFleetAndEconomy } from './fleetEconomy';
import {
  advanceProbesBySeconds,
  applyProbeStep,
  buyProbe,
  clearProbeFault,
  DEFAULT_PROBE_INVENTORY,
  dismissProbeNotice,
  launchProbe,
  updateProbeScript,
} from './probeEngine';
import {
  INITIAL_FINANCIALS,
  applyCreditDelta,
  applyDockingFee,
  checkBankruptcy,
  codexVictoryOutcome,
  enterEndGame,
  evaluateFinancialAlerts,
} from './financials';
import { calculateTransitExpenseCredits } from './transitConfirmation';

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

export const resetNewRun = (state: GameState): GameState =>
  startRunFromSeed(state, deriveFreshSeed(state.originalSeed));

/** A new run on the sector `seed` makes: the starting endowment, an empty ship, nothing discovered. */
export function startRunFromSeed(state: GameState, seed: string): GameState {
  const universe = generateUniverseFromSeed(seed);
  return {
    ...state,
    tutorial: INITIAL_TUTORIAL,
    originalSeed: universe.originalSeed,
    universeNodes: universe.universeNodes,
    universeEdges: universe.universeEdges,
    universeBodies: universe.universeBodies,
    portMarkets: generatePortMarkets(universe),
    revealedNodeIds: universe.revealedNodeIds,
    scannedSystemIds: universe.scannedSystemIds,
    probeChartedEdgeIds: [],
    knownPirateEdgeIds: [],
    knownClearEdgeIds: [],
    probes: DEFAULT_PROBE_INVENTORY,
    activeProbes: [],
    nextNpcSeqId: 1,
    latestRetiredProbeNotice: null,
    credits: GAME_CONSTANTS.INITIAL_CREDITS,
    currentEnergy: GAME_CONSTANTS.INITIAL_ENERGY,
    cargo: {},
    discoveredElementIds: [],
    lastDiscovery: null,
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
    ...INITIAL_FINANCIALS,
    milestones: INITIAL_MILESTONE_COUNTERS,
    unlockedAchievementIds: [],
    gamePhase: 'SPACEPORT_WELCOME',
    minigames: INITIAL_MINIGAMES,
    debug: INITIAL_DEBUG,
    miningProgressSeconds: 0,
    pybot: INITIAL_PYBOT_SLICE,
  };
}

// ── Install gate ─────────────────────────────────────────────────────────────

export function handleCompleteInstall(state: GameState, action: GameAction): GameState {
  const { isStandalone, existingRun } = (
    action as { payload: { isStandalone: boolean; existingRun: boolean } }
  ).payload;
  if (!isStandalone || state.gamePhase !== 'INSTALL_GATE') return state;

  const base: GameState = {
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

  const next: GameState = !existingRun
    ? {
        ...base,
        credits: GAME_CONSTANTS.INITIAL_CREDITS,
        currentEnergy: GAME_CONSTANTS.INITIAL_ENERGY,
        cargo: {},
        discoveredElementIds: [],
        lastDiscovery: null,
        endlessMode: false,
        scannedBodyIds: [],
        routeSlots: {},
        probes: DEFAULT_PROBE_INVENTORY,
        activeProbes: [],
        nextNpcSeqId: 1,
        latestRetiredProbeNotice: null,
        activeContracts: [],
        recentExpiredContracts: [],
        elapsedSeconds: 0,
        ...INITIAL_FINANCIALS,
        colonies: [],
        colonyEstablishments: [],
        milestones: INITIAL_MILESTONE_COUNTERS,
        unlockedAchievementIds: [],
        pybot: INITIAL_PYBOT_SLICE,
      }
    : base;

  return next;
}

// ── Star system hub ──────────────────────────────────────────────────────────

export function handleSelectBody(state: GameState, action: GameAction): GameState {
  if (state.gamePhase !== 'STAR_SYSTEM_HUB') return state;
  const { bodyId } = (action as { payload: { bodyId: string } }).payload;
  // Orbiting only brings the scan offer into view; START_OR_ADVANCE_SCAN accepts it.
  return { ...state, selectedBodyId: bodyId, gamePhase: 'ORBITING_BODY' };
}

export function handleEnterSpaceport(state: GameState, action: GameAction): GameState {
  const { hasSpaceport } = (action as { payload: { hasSpaceport: boolean } }).payload;
  if (state.gamePhase !== 'STAR_SYSTEM_HUB') return state;
  // The universe decides whether this system has a port; a payload that disagrees is refused.
  const portHere = resolveHasSpaceport(state, state.currentLocationId);
  if (!portHere || hasSpaceport !== portHere) return state;
  return applyDockingFee({ ...state, gamePhase: 'SPACEPORT_WELCOME' }, state.currentLocationId);
}

export function handleEngageWarp(state: GameState, action: GameAction): GameState {
  const { firstLegEnergyCost, firstLegSeconds } = (
    action as { payload: { firstLegEnergyCost: number; firstLegSeconds: number } }
  ).payload;
  if (!canEngageWarp(state.gamePhase)) return state;
  if (state.activeRoute.length === 0) return state;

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
  // The engine prices the first leg from the lane itself; a payload that differs is refused,
  // so a client can never launch a warp that is cheaper or shorter than its lane.
  const leg = computeRouteSummary(
    state.universeNodes,
    knownEdges,
    state.currentLocationId,
    state.activeRoute,
    state.currentEnergy
  ).legs.at(0);
  if (!leg) return state;
  if (leg.energyCost !== firstLegEnergyCost || leg.durationSeconds !== firstLegSeconds)
    return state;
  if (!(leg.energyCost > 0) || state.currentEnergy < leg.energyCost) return state;
  // The upfront transit burn settles at departure (never refunded mid-hop); a hop
  // whose burn would breach the bankruptcy limit does not launch at all.
  const expenseCredits = calculateTransitExpenseCredits(leg.durationSeconds);
  if (state.credits - expenseCredits < state.bankruptcyCreditLimit) return state;
  // Departure moves the first stop out of the saved course into the in-flight leg:
  // the destination is then fixed, and the saved course is the stops after it.
  const departed: GameState = {
    ...state,
    currentEnergy: state.currentEnergy - leg.energyCost,
    activeRoute: state.activeRoute.slice(1),
    activeHop: {
      fromNodeId: state.currentLocationId,
      toNodeId,
      remainingSeconds: leg.durationSeconds,
      totalSeconds: leg.durationSeconds,
      energyCost: leg.energyCost,
    },
    gamePhase: 'IN_TRANSIT',
  };
  const destinationName = lookup(state.universeNodes, toNodeId)?.name ?? toNodeId;
  const charged = applyCreditDelta(departed, {
    kind: 'TRANSIT_EXPENSE',
    deltaCredits: -expenseCredits,
    description: `Transit expense to ${destinationName} (-${expenseCredits} CR)`,
    systemId: state.currentLocationId,
  });
  return checkBankruptcy(evaluateFinancialAlerts(charged));
}

// ── Spaceport welcome ────────────────────────────────────────────────────────

export function handleEnterMarket(state: GameState): GameState {
  if (state.gamePhase !== 'SPACEPORT_WELCOME') return state;
  return { ...state, gamePhase: 'SPACEPORT_MARKET' };
}

export function handleLeaveMarket(state: GameState): GameState {
  if (state.gamePhase !== 'SPACEPORT_MARKET') return state;
  return { ...state, gamePhase: 'SPACEPORT_WELCOME' };
}

// ── Spaceport market ─────────────────────────────────────────────────────────

/**
 * The port's price for a trade, or undefined when the port does not list this element
 * (an unlisted element has no quote, so the trade is refused).
 */
function quotedTradePrice(
  state: GameState,
  direction: 'BUY' | 'SELL',
  symbol: string,
  atomicNumber: number
): number | undefined {
  const quote = lookup(marketAt(state.portMarkets, state.currentLocationId).prices, symbol);
  if (quote?.atomicNumber !== atomicNumber) return undefined;
  return direction === 'BUY' ? quote.ask : quote.bid;
}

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
  if (state.gamePhase !== 'SPACEPORT_MARKET') return state;
  if (!Number.isInteger(quantity) || quantity <= 0) return state;
  // The engine prices the trade itself: the caller's price must equal the port quote,
  // so a tampered price (including 0, negative or NaN) can never mint or drain credits.
  if (price !== quotedTradePrice(state, direction, symbol, atomicNumber)) return state;

  const total = Math.floor(price * quantity);

  if (direction === 'BUY') {
    if (state.credits < total) return state;
  } else {
    const current = state.cargo[symbol] ?? 0;
    if (current < quantity) return state;
  }

  const base: GameState =
    direction === 'BUY'
      ? applyCreditDelta(state, {
          kind: 'MARKET_BUY',
          deltaCredits: -total,
          description: `Bought ${quantity} × ${symbol} (-${total} CR)`,
        })
      : applyCreditDelta(state, {
          kind: 'MARKET_SELL',
          deltaCredits: total,
          description: `Sold ${quantity} × ${symbol} (+${total} CR)`,
        });

  const withCargo: GameState =
    direction === 'BUY'
      ? { ...base, cargo: { ...base.cargo, [symbol]: (base.cargo[symbol] ?? 0) + quantity } }
      : (() => {
          const current = state.cargo[symbol] ?? 0;
          const remaining = current - quantity;
          const newCargo =
            remaining === 0 ? omitKey(base.cargo, symbol) : { ...base.cargo, [symbol]: remaining };
          return { ...base, cargo: newCargo };
        })();

  const withDiscovery: GameState =
    direction === 'BUY' ? recordDiscovery(withCargo, symbol, atomicNumber, 'MARKET') : withCargo;

  const result = evaluateFinancialAlerts({
    ...withDiscovery,
    milestones: bumpMilestone(withDiscovery.milestones, 'tradesCompletedCount'),
  });
  if (!result.endlessMode && result.discoveredElementIds.length >= TOTAL_CODEX_ELEMENTS) {
    return enterEndGame(result, codexVictoryOutcome());
  }
  return result;
}

// ── Centralized tick handler ──────────────────────────────────────────────────
// Handles all time-based progression across phases:
// - IN_TRANSIT: warp hop countdown, ambush trigger check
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

function tickTransit(env: EngineEnv, state: GameState, deltaSeconds: number): GameState {
  const hop = state.activeHop;
  if (!hop) return state;
  // A pirated lane ambushes before any of this tick's travel time is applied.
  if (isAmbushPending(state)) return handleTriggerPirateAmbush(env, state);
  const remaining = countDown(hop.remainingSeconds, deltaSeconds);
  const elapsed = Math.min(deltaSeconds, hop.remainingSeconds);
  return applyTick(state, remaining, resolveHasSpaceport(state, hop.toNodeId), elapsed);
}

export function handleTick(env: EngineEnv, state: GameState, action: GameAction): GameState {
  const { deltaSeconds: requestedSeconds } = (action as { payload: { deltaSeconds: number } })
    .payload;
  // NaN, infinity and non-numbers are refused; a long gap is capped, never trusted.
  if (!Number.isFinite(requestedSeconds) || requestedSeconds <= 0) return state;
  const deltaSeconds = Math.min(requestedSeconds, MAX_TICK_SECONDS);

  const afterRegen = applySolarRegen(state, deltaSeconds);

  // Phase-specific tick handling
  const next =
    afterRegen.gamePhase === 'IN_TRANSIT'
      ? tickTransit(env, afterRegen, deltaSeconds)
      : afterRegen.gamePhase === 'LANDED_MINING'
        ? advanceMiningTime(afterRegen, deltaSeconds)
        : afterRegen;

  // Colony establishment keeps counting up on every tick, idle screens included.
  const building = advanceColonyBuild(next, deltaSeconds);

  // Hourly settlement (colony income, maintenance, loans) on the shared clock before the
  // contract clock advances elapsedSeconds, so ledger timestamps mark the moment inside
  // this tick each hour completed.
  const settled = advanceFleetAndEconomy(
    advanceProbesBySeconds(building, deltaSeconds),
    env.hackBotTurns,
    deltaSeconds
  );
  return advanceContractsBySeconds(settled.state, deltaSeconds);
}

// ── Unmanned probes ──────────────────────────────────────────────────────────

export function handleBuyProbe(state: GameState, action: GameAction): GameState {
  const { tierId } = (action as Extract<GameAction, { type: 'BUY_PROBE' }>).payload;
  return buyProbe(state, tierId);
}

export function handleLaunchProbe(state: GameState, action: GameAction): GameState {
  const { tierId, direction, source, scriptName } = (
    action as Extract<GameAction, { type: 'LAUNCH_PROBE' }>
  ).payload;
  return launchProbe(state, tierId, direction, { source, scriptName });
}

export function handleUpdateProbeScript(state: GameState, action: GameAction): GameState {
  return action.type === 'UPDATE_PROBE_SCRIPT' ? updateProbeScript(state, action.payload) : state;
}

export function handleProbeStep(state: GameState, action: GameAction): GameState {
  return action.type === 'PROBE_STEP' ? applyProbeStep(state, action.payload) : state;
}

export function handleProbeClearFault(state: GameState, action: GameAction): GameState {
  return action.type === 'PROBE_CLEAR_FAULT'
    ? clearProbeFault(state, action.payload.probeId)
    : state;
}

export function handleDismissProbeNotice(state: GameState): GameState {
  return dismissProbeNotice(state);
}

export function handleAckDiscovery(state: GameState): GameState {
  return acknowledgeDiscovery(state);
}
