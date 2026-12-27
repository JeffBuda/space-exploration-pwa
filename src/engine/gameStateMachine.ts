/**
 * Pure finite state machine for the Space Exploration Idle PWA.
 *
 * Enforces the 12 canonical `GamePhase` states and their transitions per the
 * Living Design & Architecture Bible. Zero React, zero DOM, no `window` /
 * `Date` / `Math.random` — every reducer handler is pure and copy-on-write.
 * The input `GameState` is never mutated; arrays are never touched with
 * `.push()`, `.pop()`, `.splice()`, `.shift()`, `.unshift()`, `.sort()`, or
 * `.reverse()`.
 *
 * Handler implementations live in `gameStateMachine.transitions.ts` and
 * `gameStateMachine.orbits.ts`; this module owns the types, the initial
 * state, the helpers, the dispatch table, and the exported `gameReducer`.
 */
import { lookup } from '@/lib/records';
import {
  type GamePhase,
  type GameState,
  type GameAction,
  type ActiveHop,
  type ContractListing,
  type ActiveContract,
  type ExpiredContractNotice,
  type EndGameOutcome,
  type EndGameOutcomeKind,
  type FinancialAlertKind,
  type FinancialAlertNotice,
  type FinancialLedgerEntry,
  type FinancialLedgerKind,
  type LoanOffer,
  type ActiveLoan,
} from './gameStateMachine.types';
import {
  INITIAL_PYBOT_SLICE,
  applyPyBotArbitration,
  handlePyBotActivate,
  handlePyBotDeactivate,
  handlePyBotPatchMemory,
  handlePyBotPause,
  handlePyBotResetMemory,
  handlePyBotResume,
  handlePyBotStep,
} from './gameStateMachine.pybot';
import { handleHackBotBreachRun } from './gameStateMachine.breach';
import { COMMS_HANDLERS } from './gameStateMachine.hackBots';
import { seedHackBots } from './hackBotSeeding';
import { INITIAL_MILESTONE_COUNTERS } from './milestoneTracker';
import { GAME_CONSTANTS } from './constants';
import { generatePortMarkets } from './portMarkets';
import { generateUniverseFromSeed } from './universeGenerator';
import { DEFAULT_PROBE_INVENTORY } from './probeEngine';
import {
  toggleSystemMenu,
  toggleDebugConsole,
  resetNewRun,
  handleCompleteInstall,
  handleSelectBody,
  handleEnterSpaceport,
  handleEngageWarp,
  handleEnterMarket,
  handleLeaveMarket,
  handleExecuteTrade,
  handleTick,
  handleBuyProbe,
  handleLaunchProbe,
  handleUpdateProbeScript,
  handleProbeStep,
  handleProbeClearFault,
  handleDismissProbeNotice,
  handleAckDiscovery,
} from './gameStateMachine.transitions';
import {
  INITIAL_MINIGAMES,
  failActiveMinigame,
  handleAbortLanding,
  handleApproachLanding,
  handleMinigameAcknowledgeResult,
  handleMinigameAssist,
  handleMinigameSubmit,
  handleStartMinigame,
  handleStartOrAdvanceScan,
  handleUndockToOrbit,
} from './gameStateMachine.minigames';
import {
  INITIAL_DEBUG,
  createDebugHandlers,
  markDebugCommandUsed,
} from './gameStateMachine.minigameDebug';
import { handleDebugMovePlayer } from './gameStateMachine.debugMove';
import { handleDebugReveal } from './gameStateMachine.debugReveal';
import { handleDebugSkipTime } from './gameStateMachine.debugSkip';
import { handleDebugRemove, handleDebugSpawn } from './gameStateMachine.debugSpawn';
import type { EngineEnv } from './engineEnv';
import {
  handleAcknowledgePirateLoss,
  handlePirateBreach,
  handleTimeSkipClick,
  handleTriggerPirateAmbush,
} from './gameStateMachine.transit';
import {
  handleResetTutorial,
  handleSetTutorialEnabled,
  handleSetTutorialScreenUnderstood,
  INITIAL_TUTORIAL,
} from './tutorialState';
import {
  handleBackToSystem,
  handleSelectMiningElement,
  handleTakeOff,
  handleContinueEndlessMode,
  handlePlotRouteNode,
  handleTapRouteNode,
  handleClearRoute,
  handleSaveRouteSlot,
  handleChartFrontierEdge,
  handleScanCurrentSystem,
} from './gameStateMachine.orbits';
import { handleEstablishColony, handleFinishColony, handleRemoveColony } from './colony';
import { loadSavedCourse } from './savedCourse';
import { INITIAL_FINANCIALS, dismissFinancialAlert } from './financials';
import {
  handleEnterJobBoard,
  handleLeaveJobBoard,
  handleAcceptContract,
  handleCompleteContract,
  handleDismissExpiredContractNotice,
  handleDebugSetCredits,
  handleDebugSetEnergy,
  handleDebugSetBankruptcyLimit,
} from './gameStateMachine.contracts';
import {
  handleEnterBank,
  handleLeaveBank,
  handleTakeLoan,
  handlePayoffLoan,
} from './gameStateMachine.loans';

// Re-export the public API from a single module.
export type {
  GamePhase,
  GameState,
  GameAction,
  ActiveHop,
  ContractListing,
  ActiveContract,
  ExpiredContractNotice,
  EndGameOutcome,
  EndGameOutcomeKind,
  FinancialAlertKind,
  FinancialAlertNotice,
  FinancialLedgerEntry,
  FinancialLedgerKind,
  LoanOffer,
  ActiveLoan,
};

// ── Initial state ────────────────────────────────────────────────────────────

/**
 * Build the deterministic starting state for a new run.
 *
 * The entire sector (systems, hyperlanes, bodies, names, fog of war) is
 * generated deterministically from `seed` so every run is reproducible.
 */
export function createInitialGameState(seed: string): GameState {
  const universe = generateUniverseFromSeed(seed);
  return {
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
    gamePhase: 'INSTALL_GATE',
    credits: GAME_CONSTANTS.INITIAL_CREDITS,
    currentEnergy: GAME_CONSTANTS.INITIAL_ENERGY,
    maxEnergy: GAME_CONSTANTS.MAX_ENERGY,
    cargo: {},
    discoveredElementIds: [],
    lastDiscovery: null,
    endlessMode: false,
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    activeRoute: [],
    activeHop: null,
    selectedBodyId: null,
    scannedBodyIds: [],
    miningElement: null,
    ambushTriggeredThisLeg: false,
    routeSlots: {},
    systemMenuOpen: false,
    debugConsoleOpen: false,
    milestones: INITIAL_MILESTONE_COUNTERS,
    unlockedAchievementIds: [],
    activeContracts: [],
    recentExpiredContracts: [],
    elapsedSeconds: 0,
    ...INITIAL_FINANCIALS,
    financialLedger: [],
    triggeredFinancialAlertIds: [],
    financialAlerts: [],
    visitedSystemIds: ['sol'],
    landedBodyIds: [],
    endGameOutcome: null,
    minigames: INITIAL_MINIGAMES,
    debug: INITIAL_DEBUG,
    miningProgressSeconds: 0,
    colonies: [],
    colonyEstablishments: [],
    pybot: INITIAL_PYBOT_SLICE,
    tutorial: INITIAL_TUTORIAL,
    hackBots: seedHackBots(universe),
    notesDocs: [],
  };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

// ── Dispatch table (keeps `gameReducer` itself below the complexity budget) ─

type StateHandler = (state: GameState, action: GameAction) => GameState;

type HandlerTable = Readonly<Record<string, StateHandler>>;

/** The handler table of one reducer: the handlers that start, judge or abort a minigame close over `env`. */
function createHandlers(env: EngineEnv): HandlerTable {
  return {
    ...envFreeHandlers,
    TICK: (state, action) => handleTick(env, state, action),
    DEBUG_SKIP_TIME: (state, action) => handleDebugSkipTime(env, state, action),
    TIME_SKIP_CLICK: (state, action) => handleTimeSkipClick(env, state, action),
    TRIGGER_PIRATE_AMBUSH: (state) => handleTriggerPirateAmbush(env, state),
    START_MINIGAME: (state, action) => handleStartMinigame(env, state, action),
    MINIGAME_SUBMIT: (state, action) => handleMinigameSubmit(env, state, action),
    MINIGAME_ACKNOWLEDGE_RESULT: (state) => handleMinigameAcknowledgeResult(env, state),
    MINIGAME_ASSIST: (state) => handleMinigameAssist(env, state),
    MINIGAME_ABORT: (state) => failActiveMinigame(env, state),
    PIRATE_BREACH: (state) => handlePirateBreach(env, state),
    UNDOCK_TO_ORBIT: (state) => handleUndockToOrbit(env, state),
    HACK_BOT_BREACH: (state, action) => handleHackBotBreachRun(env, state, action),
    START_OR_ADVANCE_SCAN: (state, action) => handleStartOrAdvanceScan(env, state, action),
    APPROACH_LANDING: (state) => handleApproachLanding(env, state),
    ABORT_LANDING: (state) => handleAbortLanding(env, state),
    ...createDebugHandlers(env),
  };
}

const envFreeHandlers: HandlerTable = {
  ...COMMS_HANDLERS,
  DEBUG_SET_CREDITS: (state, action) => handleDebugSetCredits(state, action),
  DEBUG_SET_ENERGY: (state, action) => handleDebugSetEnergy(state, action),
  DEBUG_MOVE_PLAYER: (state, action) =>
    action.type === 'DEBUG_MOVE_PLAYER'
      ? handleDebugMovePlayer(state, action.payload.placeId)
      : state,
  DEBUG_SET_BANKRUPTCY_LIMIT: (state, action) => handleDebugSetBankruptcyLimit(state, action),
  DEBUG_SPAWN: handleDebugSpawn,
  DEBUG_REMOVE: handleDebugRemove,
  DEBUG_REVEAL: handleDebugReveal,
  COMPLETE_INSTALL: (state, action) => handleCompleteInstall(state, action),
  SELECT_BODY: (state, action) => handleSelectBody(state, action),
  ENTER_SPACEPORT: handleEnterSpaceport,
  ENGAGE_WARP: (state, action) => handleEngageWarp(state, action),
  ENTER_MARKET: handleEnterMarket,
  LEAVE_MARKET: handleLeaveMarket,
  ENTER_JOB_BOARD: handleEnterJobBoard,
  LEAVE_JOB_BOARD: handleLeaveJobBoard,
  ENTER_BANK: handleEnterBank,
  LEAVE_BANK: handleLeaveBank,
  TAKE_LOAN: (state, action) => handleTakeLoan(state, action),
  PAYOFF_LOAN: (state, action) => handlePayoffLoan(state, action),
  ACCEPT_CONTRACT: (state, action) => handleAcceptContract(state, action),
  COMPLETE_CONTRACT: (state, action) => handleCompleteContract(state, action),
  DISMISS_EXPIRED_CONTRACT_NOTICE: (state, action) =>
    handleDismissExpiredContractNotice(state, action),
  EXECUTE_TRADE: (state, action) => handleExecuteTrade(state, action),
  ACKNOWLEDGE_PIRATE_LOSS: handleAcknowledgePirateLoss,
  BACK_TO_SYSTEM: handleBackToSystem,
  SELECT_MINING_ELEMENT: (state, action) => handleSelectMiningElement(state, action),
  ESTABLISH_COLONY: (state, action) =>
    action.type === 'ESTABLISH_COLONY'
      ? handleEstablishColony(state, action.payload.bodyId)
      : state,
  FINISH_COLONY: (state, action) =>
    action.type === 'FINISH_COLONY' ? handleFinishColony(state, action.payload.bodyId) : state,
  REMOVE_COLONY: (state, action) =>
    action.type === 'REMOVE_COLONY' ? handleRemoveColony(state, action.payload.bodyId) : state,
  TAKE_OFF: handleTakeOff,
  CONTINUE_ENDLESS_MODE: handleContinueEndlessMode,
  RESET_NEW_RUN: resetNewRun,
  SET_TUTORIAL_ENABLED: (state, action) =>
    action.type === 'SET_TUTORIAL_ENABLED'
      ? handleSetTutorialEnabled(state, action.payload)
      : state,
  RESET_TUTORIAL: handleResetTutorial,
  SET_TUTORIAL_SCREEN_UNDERSTOOD: (state, action) =>
    action.type === 'SET_TUTORIAL_SCREEN_UNDERSTOOD'
      ? handleSetTutorialScreenUnderstood(state, action.payload)
      : state,
  TOGGLE_SYSTEM_MENU: toggleSystemMenu,
  TOGGLE_DEBUG_CONSOLE: toggleDebugConsole,
  PLOT_ROUTE_NODE: (state, action) => handlePlotRouteNode(state, action),
  TAP_ROUTE_NODE: (state, action) => handleTapRouteNode(state, action),
  CLEAR_ROUTE: handleClearRoute,
  SAVE_ROUTE_SLOT: handleSaveRouteSlot,
  LOAD_ROUTE_SLOT: loadSavedCourse,
  SCAN_CURRENT_SYSTEM: handleScanCurrentSystem,
  CHART_FRONTIER_EDGE: (state, action) => handleChartFrontierEdge(state, action),
  BUY_PROBE: (state, action) => handleBuyProbe(state, action),
  LAUNCH_PROBE: (state, action) => handleLaunchProbe(state, action),
  UPDATE_PROBE_SCRIPT: (state, action) => handleUpdateProbeScript(state, action),
  PROBE_STEP: (state, action) => handleProbeStep(state, action),
  PROBE_CLEAR_FAULT: (state, action) => handleProbeClearFault(state, action),
  DISMISS_PROBE_NOTICE: handleDismissProbeNotice,
  ACK_DISCOVERY: handleAckDiscovery,
  DISMISS_FINANCIAL_ALERT: (state, action) =>
    dismissFinancialAlert(
      state,
      action.type === 'DISMISS_FINANCIAL_ALERT' ? action.payload?.alertId : undefined
    ),
  PYBOT_ACTIVATE: (state, action) =>
    action.type === 'PYBOT_ACTIVATE' ? handlePyBotActivate(state, action.payload) : state,
  PYBOT_PAUSE: handlePyBotPause,
  PYBOT_RESUME: handlePyBotResume,
  PYBOT_DEACTIVATE: handlePyBotDeactivate,
  PYBOT_RESET_MEMORY: handlePyBotResetMemory,
  PYBOT_PATCH_MEMORY: (state, action) =>
    action.type === 'PYBOT_PATCH_MEMORY' ? handlePyBotPatchMemory(state, action.payload) : state,
};

// ── Reducer ──────────────────────────────────────────────────────────────────

/**
 * Pure finite-state reducer. Returns a new `GameState` for every action;
 * never mutates the input. Unknown action types return state unchanged.
 */
/** Actions that may still run after bankruptcy: reset, passive clock/overlays, and dev overrides. */
const BANKRUPT_ALLOWED_ACTIONS: ReadonlySet<GameAction['type']> = new Set([
  'RESET_NEW_RUN',
  'TICK',
  'TIME_SKIP_CLICK',
  'TOGGLE_SYSTEM_MENU',
  'TOGGLE_DEBUG_CONSOLE',
  'DEBUG_SET_CREDITS',
  'DEBUG_SET_ENERGY',
  'DEBUG_SET_BANKRUPTCY_LIMIT',
  'DEBUG_SET_MINIGAME_PARAM',
  'DEBUG_RESET_MINIGAME_PARAMS',
  'DISMISS_FINANCIAL_ALERT',
  'ACK_DISCOVERY',
  'SET_TUTORIAL_ENABLED',
  'RESET_TUTORIAL',
  'SET_TUTORIAL_SCREEN_UNDERSTOOD',
  'PYBOT_PAUSE',
  'PYBOT_DEACTIVATE',
  'PYBOT_RESET_MEMORY',
]);

export function createGameReducer(env: EngineEnv) {
  const handlers = createHandlers(env);
  const reduceSingle = (state: GameState, action: GameAction): GameState => {
    const marked = markDebugCommandUsed(state, action);
    const handler = lookup(handlers, action.type);
    if (!handler) return marked;
    // Bankruptcy is terminal: no gameplay action may resurrect the run below the limit.
    if (
      marked.gamePhase === 'END_GAME' &&
      marked.endGameOutcome?.outcome === 'BANKRUPTCY' &&
      !BANKRUPT_ALLOWED_ACTIONS.has(action.type)
    ) {
      return marked;
    }
    return resetFlownLegsWhenRouteEmpty(handler(marked, action));
  };
  return function gameReducer(state: GameState, action: GameAction): GameState {
    if (action.type === 'PYBOT_STEP') {
      return handlePyBotStep(state, action.payload, reduceSingle);
    }
    const next = reduceSingle(state, action);
    return applyPyBotArbitration(state, next, action);
  };
}

/** An emptied route restarts leg counting, once no leg is still in flight. */
function resetFlownLegsWhenRouteEmpty(state: GameState): GameState {
  if (state.activeRoute.length > 0 || state.activeHop || !state.routeLegsDone) return state;
  return { ...state, routeLegsDone: 0 };
}
