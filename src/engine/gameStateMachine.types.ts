/**
 * Shared type definitions for the pure finite state machine.
 *
 * Kept in a leaf module so the handler modules can import the types without
 * creating a circular dependency on the reducer module.
 */
import type { RouteEdge, StarNode } from './mapTypes';
import type { ActiveProbe, ProbeDirection, ProbeTierId, RetiredProbeNotice } from './probe.types';
import type {
  MinigameKind,
  MinigameLog,
  MinigamesState,
  MinigameTuning,
} from './minigames/minigame.types';

/**
 * Milestone counters for achievement progression tracking.
 * Kept in GameState so they persist across sessions via IndexedDB.
 */
export interface MilestoneCounters {
  readonly totalWarpSeconds: number;
  readonly piratesEvadedCount: number;
  readonly tradesCompletedCount: number;
  readonly safeLandingsCount: number;
  readonly frontierEdgesChartedCount: number;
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

/** Why a run ended: the Codex was completed, or the balance fell past the bankruptcy limit. */
export type EndGameOutcomeKind = 'CODEX_VICTORY' | 'BANKRUPTCY';

export interface EndGameOutcome {
  readonly outcome: EndGameOutcomeKind;
  readonly reason: EndGameOutcomeKind;
  readonly headline: string;
  readonly narrative: string;
}

/** One signed credit movement; `deltaCredits` is negative for expenses, positive for income. */
export type FinancialLedgerKind =
  | 'MAINTENANCE_BILL'
  | 'DOCKING_FEE'
  | 'TRANSIT_EXPENSE'
  | 'MARKET_BUY'
  | 'MARKET_SELL'
  | 'CONTRACT_DEPOSIT'
  | 'CONTRACT_PAYOUT'
  | 'PROBE_BUY'
  | 'LOAN_TAKEN'
  | 'LOAN_HOURLY_PAYMENT'
  | 'LOAN_PAID_OFF'
  | 'OTHER';

export interface FinancialLedgerEntry {
  readonly id: string;
  readonly timestampElapsedSeconds: number;
  readonly kind: FinancialLedgerKind;
  readonly deltaCredits: number;
  readonly balanceAfter: number;
  readonly systemId: string;
  readonly description: string;
}

export type FinancialAlertKind = 'LOW_BALANCE' | 'NEGATIVE_BALANCE' | 'FINAL_BILL_WARNING';

/** An unacknowledged risk notice, surfaced in the help slot, the Log tab and the away report. */
export interface FinancialAlertNotice {
  readonly id: string;
  readonly kind: FinancialAlertKind;
  readonly message: string;
  readonly triggeredAtElapsedSeconds: number;
  /** Seconds until the bill that would breach the bankruptcy limit; only on `FINAL_BILL_WARNING`. */
  readonly secondsUntilFinalBill?: number;
}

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
  readonly safety: 'Safe' | 'Unsafe';
  /** Pre-scan spectral clues derived from `minableElements`. */
  readonly resourceHints: readonly string[];
  /** Empty [] on barren or Unsafe bodies. */
  readonly minableElements: readonly string[];
}

// ── Spaceport contracts (Job Board) ──────────────────────────────────────────

export type ContractKind = 'passenger' | 'element_supply';
/** Local = 1–2 hops, Mid-Range = 3–4 hops, Epic = 5+ hops. */
export type ContractDistanceTier = 'local' | 'mid_range' | 'epic';
/** Wall-clock deadline family: sprint 5m–45m, session 2h–12h, multi-day 1d–7d, or none. */
export type ContractDeadlineBucket = 'sprint' | 'session' | 'multi_day' | 'untimed';

export interface ContractListing {
  readonly id: string;
  readonly kind: ContractKind;
  readonly distanceTier: ContractDistanceTier;
  readonly deadlineBucket: ContractDeadlineBucket;
  /** Procedural full name when `kind === 'passenger'`. */
  readonly passengerName?: string;
  /** Periodic Table symbol when `kind === 'element_supply'`. */
  readonly elementSymbol?: string;
  /** Integer units required when `kind === 'element_supply'`. */
  readonly elementQuantity?: number;
  readonly originSystemId: string;
  readonly destinationSystemId: string;
  readonly hopCount: number;
  /** Real wall-clock seconds allowed after acceptance; `null` = no deadline. */
  readonly timeLimitSeconds: number | null;
  /** Whole-integer Credit reward; scales with hop count and deadline urgency. */
  readonly bidCredits: number;
  /** Whole-integer upfront collateral (>= 1) charged on EVERY contract, even untimed ones. */
  readonly depositCredits: number;
}

export interface ActiveContract extends ContractListing {
  /** Game clock (`GameState.elapsedSeconds`) at the moment of acceptance. */
  readonly acceptedAtElapsedSeconds: number;
  /** Wall-clock seconds left; `null` for a contract with no deadline (never expires). */
  readonly remainingSeconds: number | null;
}

export interface ExpiredContractNotice {
  readonly id: string;
  readonly kind: ContractKind;
  /** Passenger full name or "{qty} {Symbol}". */
  readonly title: string;
  readonly originSystemId: string;
  readonly destinationSystemId: string;
  readonly depositCredits: number;
  readonly bidCredits: number;
  /** Whole seconds on the game clock (`GameState.elapsedSeconds`) when it expired. */
  readonly expiredAtTick: number;
}

// ── Spaceport bank loans ─────────────────────────────────────────────────────

/** One deterministic offer from a port bank's catalog (see `loans.ts`). */
export interface LoanOffer {
  readonly id: string;
  readonly systemId: string;
  /** Whole credits paid out at origination. */
  readonly principalCredits: number;
  /** Simple interest over the full term, as a fraction of principal (e.g. 0.12). */
  readonly interestRate: number;
  /** Fixed term in hours; the loan amortizes to zero over exactly this span. */
  readonly termHours: number;
  /** Simple interest over the term: `Math.round(principalCredits * interestRate)`. */
  readonly totalInterestCredits: number;
  /** `principalCredits + totalInterestCredits`, owed in full by the final hour. */
  readonly totalOwedCredits: number;
}

/** A loan taken from a bank offer; copy-on-write, aged by the shared financial clock. */
export interface ActiveLoan {
  readonly id: string;
  readonly offerId: string;
  readonly systemId: string;
  readonly principalCredits: number;
  readonly interestRate: number;
  readonly termHours: number;
  readonly totalInterestCredits: number;
  readonly totalOwedCredits: number;
  /** Principal not yet repaid by hourly bills (whole credits). */
  readonly remainingPrincipalCredits: number;
  /** Interest already settled by hourly bills (whole credits). */
  readonly interestPaidCredits: number;
  /** Whole hourly bills already deducted for this loan. */
  readonly hoursBilled: number;
  /** Seconds since the last hourly loan bill (drives the next one). */
  readonly secondsSinceLastBill: number;
  /** Seconds since origination, capped in effect at the term by the payoff math. */
  readonly accruedSeconds: number;
  /** Scheduled loan charges accrued since the last hourly bill, in credits (may be fractional until billed). */
  readonly pendingLoanCredits: number;
  readonly takenAtElapsedSeconds: number;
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
  /** Fog of war: ['sol', ...directNeighborsOfSol] at new-game start. */
  revealedNodeIds: readonly string[];
  /** Systems whose outgoing hyperlanes have been revealed by a System Scan. */
  scannedSystemIds: readonly string[];
  /** Hyperlanes an unmanned probe has flown, charted even when neither end is scanned. */
  probeChartedEdgeIds: readonly string[];

  // ── Unmanned probes ───────────────────────────────────────────────────────
  /** Owned, not yet launched probes per tier (no cargo cap). */
  probes: Readonly<Record<ProbeTierId, number>>;
  /** Launched probes still flying. */
  activeProbes: readonly ActiveProbe[];
  /** The latest probe that lost contact; shown in the help slot until dismissed. */
  latestRetiredProbeNotice: RetiredProbeNotice | null;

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
  /** Seconds accrued since the last hourly maintenance bill (always < 3600 after a bill). */
  maintenanceElapsedSeconds: number;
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
}

export interface DebugSetMinigameParam {
  readonly kind: MinigameKind;
  readonly paramId: string;
  readonly value: number;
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
        /** Omit to apply the engine's pirate toll (`computePirateToll`). */
        stolenCargo?: Readonly<Record<string, number>>;
        destinationHasSpaceport?: boolean;
      };
    }
  | { type: 'START_OR_ADVANCE_SCAN'; payload: { bodyId: string } }
  | { type: 'APPROACH_LANDING' }
  | { type: 'BACK_TO_SYSTEM' }
  | { type: 'ABORT_LANDING' }
  | { type: 'SELECT_MINING_ELEMENT'; payload: { elementSymbol: string } }
  | {
      type: 'ADVANCE_MINING';
      payload: { elementSymbol: string; units: number; atomicNumber: number };
    }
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
  | { type: 'LAUNCH_PROBE'; payload: { tierId: ProbeTierId; direction: ProbeDirection } }
  | { type: 'DISMISS_PROBE_NOTICE' }
  | { type: 'ACK_DISCOVERY' }
  | { type: 'DISMISS_FINANCIAL_ALERT'; payload?: { alertId?: string } }
  | { type: 'DEBUG_SET_BANKRUPTCY_LIMIT'; payload: { limitCredits: number } }
  | { type: 'DEBUG_SET_CREDITS'; payload: { credits: number } }
  | { type: 'DEBUG_SET_ENERGY'; payload: { energy: number } }
  | { type: 'DEBUG_SET_MINIGAME_PARAM'; payload: DebugSetMinigameParam }
  | { type: 'DEBUG_RESET_MINIGAME_PARAMS'; payload: { kind?: MinigameKind; paramId?: string } }
  | { type: 'START_MINIGAME'; payload: { kind: MinigameKind } }
  | { type: 'DEBUG_START_MINIGAME'; payload: { kind: MinigameKind; practice?: boolean } };

/** One leg about to be flown: its destination, energy cost and warp duration. */
export interface TransitLegInput {
  readonly fromNodeId?: string;
  readonly toNodeId: string;
  readonly energyCost: number;
  readonly durationSeconds: number;
}

/** Which departure flavor the confirmation modal shows, worst first. */
export type TransitConfirmationVariant =
  'insufficient_energy' | 'debt_warning' | 'both_low' | 'low_energy' | 'low_credits' | 'standard';

/** Everything the transit confirmation modal prints, already computed by the pure engine helper. */
export interface TransitConfirmationView {
  readonly currentSystemName: string;
  readonly destinationSystemName: string;
  readonly travelDurationSeconds: number;
  readonly travelDuration: string;
  readonly energyCost: number;
  readonly currentEnergy: number;
  readonly projectedEnergyAfterLaunch: number;
  readonly upfrontExpenseCredits: number;
  readonly currentCredits: number;
  readonly projectedCreditsAfterDeparture: number;
  readonly energyShortfall: number;
  readonly variant: TransitConfirmationVariant;
  /** False when energy is short or the upfront burn would breach the bankruptcy limit. */
  readonly canDepart: boolean;
  readonly isLowEnergy: boolean;
  readonly isCreditStrained: boolean;
  readonly isDebtWarning: boolean;
  /** Seconds to the nearest timed-contract deadline, or null when none is timed. */
  readonly nearestContractRemainingSeconds: number | null;
  /** True when the leg is not known-clear (known pirated, or an unknown non-Sol lane). */
  readonly hasPirateRisk: boolean;
  /** True only when the lane is known pirated (never the seeded truth). */
  readonly pirateLaneKnown: boolean;
}

/** Dispatch signature shared by the hooks layer and screen components. */
export type GameDispatch = (action: GameAction) => void;
