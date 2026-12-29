/**
 * Shared type definitions for the pure finite state machine.
 *
 * Kept in a leaf module so the handler modules can import the types without
 * creating a circular dependency on the reducer module.
 */
import type { DebugRemovePayload, DebugSpawnPayload } from './debugSpawn.types';
import type { RouteEdge, StarNode } from './mapTypes';
import type { HackBotRecord, HackBotSettlement } from './hackBot.types';
import type { NoteDoc, NoteDocPatch } from './notes.types';
import type {
  ActiveProbe,
  LostProbe,
  ProbeDirection,
  ProbeLogEntry,
  ProbeTierId,
  RetiredProbeNotice,
} from './probe.types';
import type { ColonyEstablishment, MiningColony } from './colony.types';
import type {
  MinigameKind,
  MinigameLog,
  MinigamesState,
  MinigameTuning,
} from './minigames/minigame.types';

import type {
  ActiveContract,
  ContractDeadlineBucket,
  ContractDistanceTier,
  ContractKind,
  ContractListing,
  ExpiredContractNotice,
} from './contract.types';

import type { ActiveLoan, LoanOffer } from './loan.types';
import type { PortListings } from './portMarket.types';
import type {
  PyBotActivatePayload,
  PyBotCountersSlice,
  PyBotFaultSlice,
  PyBotJsonObject,
  PyBotJsonPrimitive,
  PyBotJsonValue,
  PyBotMemoryKeySize,
  PyBotMode,
  PyBotPatchMemoryPayload,
  PyBotRngState,
  PyBotSlice,
  PyBotStackFrame,
} from './pybot.types';

import type {
  EndGameOutcome,
  EndGameOutcomeKind,
  FinancialAlertKind,
  FinancialAlertNotice,
  FinancialLedgerEntry,
  FinancialLedgerKind,
  TransitConfirmationVariant,
  TransitConfirmationView,
  TransitLegInput,
} from './transitFinancial.types';

export type { ActiveLoan, LoanOffer };
export type {
  EndGameOutcome,
  EndGameOutcomeKind,
  FinancialAlertKind,
  FinancialAlertNotice,
  FinancialLedgerEntry,
  FinancialLedgerKind,
  TransitConfirmationVariant,
  TransitConfirmationView,
  TransitLegInput,
};
export type {
  PyBotActivatePayload,
  PyBotCountersSlice,
  PyBotFaultSlice,
  PyBotJsonObject,
  PyBotJsonPrimitive,
  PyBotJsonValue,
  PyBotMemoryKeySize,
  PyBotMode,
  PyBotPatchMemoryPayload,
  PyBotRngState,
  PyBotSlice,
  PyBotStackFrame,
};

export type {
  ActiveContract,
  ContractDeadlineBucket,
  ContractDistanceTier,
  ContractKind,
  ContractListing,
  ExpiredContractNotice,
};

export interface MilestoneCounters {
  readonly totalWarpSeconds: number;
  readonly piratesEvadedCount: number;
  readonly tradesCompletedCount: number;
  readonly safeLandingsCount: number;
  readonly frontierEdgesChartedCount: number;
  /** Absent in older saves, which read as 0 (an optional field keeps them valid). */
  readonly capitalShipsDestroyedCount?: number;
  readonly multiHopCompleted: boolean;
  readonly minedExoticOrRare: boolean;
  readonly visitedNonSolSystem: boolean;
}

// ── Game phases ──────────────────────────────────────────────────────────────
export type GamePhase =
  | 'INSTALL_GATE'
  | 'STAR_SYSTEM_HUB'
  | 'SPACEPORT_WELCOME'
  | 'SPACEPORT_MARKET'
  | 'SPACEPORT_JOB_BOARD'
  | 'SPACEPORT_BANK'
  | 'IN_TRANSIT'
  | 'PIRATE_LOSS'
  | 'ORBITING_BODY'
  | 'MINIGAME'
  | 'LANDED_MINING'
  | 'END_GAME';

// ── Types ────────────────────────────────────────────────────────────────────

export interface ActiveHop {
  fromNodeId: string;
  toNodeId: string;
  remainingSeconds: number;
  /** Full duration of this hop (fixed at departure); progress = 1 - remaining / total.
   *  Absent on hops saved before this field existed: those read as 0% progress. */
  totalSeconds?: number;
  energyCost: number;
}

/** A pre-generated planet or moon with its minable Periodic Table elements. */
export interface CelestialBody {
  readonly id: string;
  readonly systemId: string;
  /** null for planets, the parent planet's id for moons. */
  readonly parentBodyId: string | null;
  readonly kind: 'planet' | 'moon';
  readonly name: string;
  /** Unknown to the player until the body is scanned; empty [] on barren bodies. */
  readonly minableElements: readonly string[];
}

export interface GameState {
  // ── Seed & pre-generated universe ─────────────────────────────────────────
  /** The run's foundational seed; preserved on CONTINUE_ENDLESS_MODE. */
  originalSeed: string;
  /** All pre-generated star systems in the sector graph. */
  universeNodes: Readonly<Record<string, StarNode>>;
  /** All pre-generated hyperlane edges (single connected component). */
  universeEdges: readonly RouteEdge[];
  /** Pre-generated celestial bodies keyed by system nodeId. */
  universeBodies: Readonly<Record<string, readonly CelestialBody[]>>;
  /** Spaceport markets keyed by system id: each port's listed elements and prices. */
  portMarkets: PortListings;
  /** Fog of war: ['sol', ...directNeighborsOfSol] at new-game start. */
  revealedNodeIds: readonly string[];
  /** Systems whose outgoing hyperlanes have been revealed by a System Scan. */
  scannedSystemIds: readonly string[];
  /** Hyperlanes an unmanned probe has flown, charted even when neither end is scanned. */
  probeChartedEdgeIds: readonly string[];

  // ── Unmanned probes & NPC sequencing ──────────────────────────────────────
  /** Owned, not yet launched probes per tier (no cargo cap). */
  probes: Readonly<Record<ProbeTierId, number>>;
  /** Launched programmable Recon Probes still in the fleet. */
  activeProbes: readonly ActiveProbe[];
  /** Monotonic sequence counter for deterministic NPC turn-queue ordering. */
  nextNpcSeqId: number;
  /** The latest probe that lost contact; shown in the help slot until dismissed. */
  latestRetiredProbeNotice: RetiredProbeNotice | null;
  /** Probes that lost contact, oldest first, capped at `LOST_PROBE_HISTORY_MAX`; absent in older saves. */
  lostProbes?: readonly LostProbe[];

  // ── Existing run & navigation state ───────────────────────────────────────
  gamePhase: GamePhase;
  credits: number;
  currentEnergy: number;
  maxEnergy: number;
  cargo: Readonly<Record<string, number>>;
  discoveredElementIds: readonly number[];
  endlessMode: boolean;
  currentLocationId: string;
  lastSpaceportSystemId: string;
  activeRoute: readonly string[];
  /** Legs of the plotted route already flown; 0 once the route is empty. Absent in older saves. */
  routeLegsDone?: number;
  activeHop: ActiveHop | null;
  selectedBodyId: string | null;
  scannedBodyIds: readonly string[];
  miningElement: string | null;
  ambushTriggeredThisLeg: boolean;
  routeSlots: Readonly<Record<string, readonly string[]>>;
  systemMenuOpen: boolean;
  debugConsoleOpen: boolean;
  /** Persistent milestone counters for achievement tracking. */
  milestones: MilestoneCounters;
  /** IDs of achievements that have been unlocked. */
  unlockedAchievementIds: readonly string[];

  // ── Spaceport contracts ───────────────────────────────────────────────────
  /** Accepted contracts (max 4 at once). Passengers live here, never in `cargo`. */
  activeContracts: readonly ActiveContract[];
  /** Latest expired-contract notices (dismissible; capped). */
  recentExpiredContracts: readonly ExpiredContractNotice[];
  /** Game clock in seconds, advanced by TICK / TIME_SKIP_CLICK / offline progression. */
  elapsedSeconds: number;

  // ── Ship finances ──────────────────────────────────────────────────────────
  /** Seconds accrued since the last hourly settlement boundary (always < 3600 after settlement). */
  hourlyRemainderSeconds: number;
  /** Maintenance accrued since the last bill, in credits (may be fractional until billed). */
  pendingMaintenanceCredits: number;
  /** Every signed credit movement this run, newest last (capped; see `totalCreditsEarned`). */
  financialLedger: readonly FinancialLedgerEntry[];
  /** Alert kinds already fired for the current crossing; cleared when the balance recovers. */
  triggeredFinancialAlertIds: readonly string[];
  /** Unacknowledged risk notices, oldest first. */
  financialAlerts: readonly FinancialAlertNotice[];
  /** Negative balance that ends the run in bankruptcy. */
  bankruptcyCreditLimit: number;
  /** Cumulative positive credit income this run (never capped, unlike the ledger). */
  totalCreditsEarned: number;
  /** Cumulative game seconds this run; mirrors `elapsedSeconds` on a fresh run. */
  totalElapsedSeconds: number;
  /** Systems arrived at this run, Sol first. */
  visitedSystemIds: readonly string[];
  /** Bodies landed on (mined at) this run. */
  landedBodyIds: readonly string[];
  /** Contracts turned in this run. */
  contractsCompletedCount: number;
  /** Set exactly while `gamePhase === 'END_GAME'`; null otherwise. */
  endGameOutcome: EndGameOutcome | null;
  /** Active bank loans (at most `MAX_ACTIVE_LOANS`); default `[]` on older saves. */
  activeLoans: readonly ActiveLoan[];
  /** Cumulative principal ever borrowed this run, for the end-game summary. */
  totalLoanBorrowedCredits: number;

  // ── Mining colonies ────────────────────────────────────────────────────────
  /** Active colonies, one per body, earning hourly profit-share income. Default `[]`. */
  colonies: readonly MiningColony[];
  /** Colony builds under way, one per body, in the order they began. Default `[]`. */
  colonyEstablishments: readonly ColonyEstablishment[];

  // ── Arcade minigames ───────────────────────────────────────────────────────
  /** Arcade minigames: attempt counters, the active run's seeded key, the latest assist roll. */
  minigames: MinigamesState;
  /** Tester overrides; a rule flag, so it is saved and a replay can be reproduced. */
  debug: DebugState;
  /** Seconds accrued toward the current extraction cycle (LANDED_MINING phase). */
  miningProgressSeconds: number;
  /** Lanes that ambushed the player or that a probe found pirated. */
  knownPirateEdgeIds: readonly string[];
  /** Lanes the player flew from a non-Sol system without an ambush, or that a probe found clear. */
  knownClearEdgeIds: readonly string[];
  /** The latest first-time element discovery, until acknowledged. Absent in older saves. */
  lastDiscovery?: DiscoveryRecord | null;

  // ── AutoPylot ──────────────────────────────────────────────────────────────
  /** Player-written Python automation slice (`AutoPylot`); `IDLE` until a checked script is activated. */
  pybot: PyBotSlice;
  /** Tutorial mode: whether help modals auto-open on screen load, and which screens the
   *  player has marked "I understand this screen" for so they stop appearing. */
  tutorial: TutorialState;

  // ── Comms: hacked bots and notes ───────────────────────────────────────────
  /** Hacked freighter bots the player controls; empty until a breach adds one. */
  hackBots?: readonly HackBotRecord[];
  /** Comms → Notes documents, saved with the run. */
  notesDocs?: readonly NoteDoc[];
}

export type DiscoverySource = 'MINING' | 'MARKET';

export interface DiscoveryRecord {
  readonly symbol: string;
  readonly atomicNumber: number;
  readonly source: DiscoverySource;
}

/** Tester settings: per-game parameter overrides and whether any is in force. */
export interface DebugState {
  readonly minigameTuning: MinigameTuning;
  /** True while any override is set; a tuned run is labelled so it is never mistaken for a normal one. */
  readonly tuned: boolean;
  /**
   * Set by the first `DEBUG_*` action of a run, valid or not; only a new run clears it. Optional so
   * states built before the flag existed still type-check; a missing value reads as unused.
   */
  readonly commandUsed?: boolean;
}

export interface DebugSetMinigameParam {
  readonly kind: MinigameKind;
  readonly paramId: string;
  readonly value: number;
}

/** Tutorial state: whether help modals auto-open on screen load, and the screen help ids
 *  the player has marked "I understand this screen" for (so they stop auto-opening). */
export interface TutorialState {
  readonly enabled: boolean;
  readonly dismissedScreenIds: readonly string[];
}

// ── Actions ──────────────────────────────────────────────────────────────────

export type GameAction =
  | { type: 'COMPLETE_INSTALL'; payload: { isStandalone: boolean; existingRun: boolean } }
  | { type: 'SELECT_BODY'; payload: { bodyId: string } }
  | { type: 'ENTER_SPACEPORT'; payload: { hasSpaceport: boolean } }
  | { type: 'ENGAGE_WARP'; payload: { firstLegEnergyCost: number; firstLegSeconds: number } }
  | { type: 'ENTER_MARKET' }
  | { type: 'UNDOCK_TO_ORBIT' }
  | { type: 'LEAVE_MARKET' }
  | { type: 'ENTER_JOB_BOARD' }
  | { type: 'LEAVE_JOB_BOARD' }
  | { type: 'ENTER_BANK' }
  | { type: 'LEAVE_BANK' }
  | { type: 'TAKE_LOAN'; payload: { offerId: string } }
  | { type: 'PAYOFF_LOAN'; payload: { loanId: string } }
  | { type: 'ACCEPT_CONTRACT'; payload: { contract: ContractListing } }
  | { type: 'COMPLETE_CONTRACT'; payload: { contractId: string } }
  | { type: 'DISMISS_EXPIRED_CONTRACT_NOTICE'; payload?: { contractId?: string } }
  | {
      type: 'EXECUTE_TRADE';
      payload: {
        direction: 'BUY' | 'SELL';
        symbol: string;
        quantity: number;
        price: number;
        atomicNumber: number;
      };
    }
  | {
      type: 'TICK';
      payload: { deltaMs: number; deltaSeconds: number; destinationHasSpaceport?: boolean };
    }
  | {
      type: 'TIME_SKIP_CLICK';
      payload: { comboTier: number; destinationHasSpaceport?: boolean };
    }
  | { type: 'TRIGGER_PIRATE_AMBUSH' }
  | { type: 'MINIGAME_SUBMIT'; payload: { log: MinigameLog } }
  | { type: 'MINIGAME_ACKNOWLEDGE_RESULT' }
  | { type: 'MINIGAME_ASSIST' }
  | { type: 'MINIGAME_ABORT' }
  | { type: 'PIRATE_BREACH' }
  | {
      type: 'ACKNOWLEDGE_PIRATE_LOSS';
      payload: {
        destinationHasSpaceport?: boolean;
      };
    }
  | { type: 'START_OR_ADVANCE_SCAN'; payload: { bodyId: string } }
  | { type: 'APPROACH_LANDING' }
  | { type: 'BACK_TO_SYSTEM' }
  | { type: 'ABORT_LANDING' }
  | { type: 'SELECT_MINING_ELEMENT'; payload: { elementSymbol: string } }
  | { type: 'ESTABLISH_COLONY'; payload: { bodyId: string } }
  | { type: 'FINISH_COLONY'; payload: { bodyId: string } }
  | { type: 'REMOVE_COLONY'; payload: { bodyId: string } }
  | { type: 'TAKE_OFF' }
  | { type: 'CONTINUE_ENDLESS_MODE' }
  | { type: 'RESET_NEW_RUN' }
  | { type: 'TOGGLE_SYSTEM_MENU' }
  | { type: 'TOGGLE_DEBUG_CONSOLE' }
  | { type: 'PLOT_ROUTE_NODE'; payload: { nodeId: string } }
  | { type: 'TAP_ROUTE_NODE'; payload: { nodeId: string } }
  | { type: 'CLEAR_ROUTE' }
  | { type: 'SAVE_ROUTE_SLOT' }
  | { type: 'LOAD_ROUTE_SLOT' }
  | { type: 'SCAN_CURRENT_SYSTEM' }
  | { type: 'CHART_FRONTIER_EDGE'; payload: { frontierNodeId: string } }
  | { type: 'BUY_PROBE'; payload: { tierId: ProbeTierId } }
  | {
      type: 'LAUNCH_PROBE';
      payload: {
        tierId: ProbeTierId;
        direction: ProbeDirection;
        source?: string;
        scriptName?: string;
      };
    }
  | {
      type: 'UPDATE_PROBE_SCRIPT';
      payload: {
        probeId: string;
        scriptName: string;
        source: string;
        lastVerifiedSnapshot?: string;
      };
    }
  | {
      type: 'PROBE_STEP';
      payload: {
        probeId: string;
        memory: PyBotJsonObject;
        rng: PyBotRngState;
        fault: PyBotFaultSlice | null;
        status?: 'active' | 'faulted';
        logs?: readonly ProbeLogEntry[];
      };
    }
  | { type: 'PROBE_CLEAR_FAULT'; payload: { probeId: string } }
  | { type: 'DISMISS_PROBE_NOTICE' }
  | { type: 'ACK_DISCOVERY' }
  | { type: 'DISMISS_FINANCIAL_ALERT'; payload?: { alertId?: string } }
  | { type: 'DEBUG_SET_BANKRUPTCY_LIMIT'; payload: { limitCredits: number } }
  | { type: 'DEBUG_SET_CREDITS'; payload: { credits: number } }
  | { type: 'DEBUG_SET_ENERGY'; payload: { energy: number } }
  | { type: 'DEBUG_MOVE_PLAYER'; payload: { placeId: string } }
  | { type: 'DEBUG_SPAWN'; payload: DebugSpawnPayload }
  | { type: 'DEBUG_REMOVE'; payload: DebugRemovePayload }
  | { type: 'DEBUG_SKIP_TIME'; payload: { seconds: number } }
  | { type: 'DEBUG_REVEAL'; payload: { systemIds: readonly string[]; scan: boolean } }
  | { type: 'DEBUG_NEW_RUN'; payload: { seed: string } }
  | { type: 'DEBUG_SET_MINIGAME_PARAM'; payload: DebugSetMinigameParam }
  | { type: 'DEBUG_RESET_MINIGAME_PARAMS'; payload: { kind?: MinigameKind; paramId?: string } }
  | { type: 'START_MINIGAME'; payload: { kind: MinigameKind } }
  | { type: 'DEBUG_START_MINIGAME'; payload: { kind: MinigameKind; practice?: boolean } }
  | { type: 'SET_TUTORIAL_ENABLED'; payload: { enabled: boolean } }
  | { type: 'RESET_TUTORIAL' }
  | { type: 'SET_TUTORIAL_SCREEN_UNDERSTOOD'; payload: { screenId: string; understood: boolean } }
  | { type: 'PYBOT_ACTIVATE'; payload: PyBotActivatePayload }
  | { type: 'PYBOT_PAUSE'; payload?: { reason?: string } }
  | { type: 'PYBOT_RESUME' }
  | { type: 'PYBOT_DEACTIVATE' }
  | { type: 'PYBOT_RESET_MEMORY' }
  | { type: 'PYBOT_PATCH_MEMORY'; payload: PyBotPatchMemoryPayload }
  | { type: 'PYBOT_STEP'; payload: { commit: PyBotSlice; actions?: readonly GameAction[] } }
  | { type: 'NOTE_CREATE'; payload?: { title?: string; body?: string } }
  | { type: 'NOTE_UPDATE'; payload: { id: string; patch: NoteDocPatch } }
  | { type: 'NOTE_DELETE'; payload: { id: string } }
  | { type: 'HACK_BOT_ARM'; payload: { botId: string; source: string; isRestoredDefault: boolean } }
  | { type: 'HACK_BOT_COPY_TO_NOTE'; payload: { botId: string; currentEditorSource: string } }
  | { type: 'HACK_BOT_BREACH'; payload: { botId: string } }
  | { type: 'HACK_BOT_SET_SETTLEMENT'; payload: { botId: string; settlement: HackBotSettlement } }
  | { type: 'HACK_BOT_PAUSE'; payload: { botId: string } }
  | { type: 'HACK_BOT_RESUME'; payload: { botId: string } };

/** Dispatch signature shared by the hooks layer and screen components. */
export type GameDispatch = (action: GameAction) => void;
