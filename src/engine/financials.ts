/**
 * Ship operating expenses: hourly maintenance accrual, the unified financial
 * ledger, risk alerts and bankruptcy. Pure and copy-on-write, like every
 * engine module. `advanceFinancialClock` is the single time-advance path:
 * TICK, TIME_SKIP_CLICK, offline progression and StarBot waits (which dispatch
 * TICK) all run through it, so an hour costs the same everywhere.
 */
import { lookup } from '@/lib/records';
import { createScopedRng } from './codexNaming';
import type { StarNode } from './mapTypes';
import {
  DEFAULT_BANKRUPTCY_CREDIT_LIMIT,
  HOURLY_MAINTENANCE_COST_CR,
  MAINTENANCE_INTERVAL_SECONDS,
  MAX_FINANCIAL_LEDGER_ENTRIES,
  travelLyFromMapLy,
} from './constants';
import {
  ageLoans,
  billDueLoans,
  hourlyDebtServiceCredits,
  loanInstallmentsDueWithin,
} from './loans';
import type {
  EndGameOutcome,
  FinancialAlertKind,
  FinancialAlertNotice,
  FinancialLedgerEntry,
  FinancialLedgerKind,
  GameState,
} from './gameStateMachine.types';

type FinancialFields = Pick<
  GameState,
  | 'maintenanceElapsedSeconds'
  | 'pendingMaintenanceCredits'
  | 'financialLedger'
  | 'triggeredFinancialAlertIds'
  | 'financialAlerts'
  | 'bankruptcyCreditLimit'
  | 'totalCreditsEarned'
  | 'totalElapsedSeconds'
  | 'visitedSystemIds'
  | 'landedBodyIds'
  | 'contractsCompletedCount'
  | 'endGameOutcome'
  | 'activeLoans'
  | 'totalLoanBorrowedCredits'
>;

/** Fresh-run financial fields; older saves get the same shapes from the migration in `saveMigrations.ts`. */
export const INITIAL_FINANCIALS: FinancialFields = {
  maintenanceElapsedSeconds: 0,
  pendingMaintenanceCredits: 0,
  financialLedger: [],
  triggeredFinancialAlertIds: [],
  financialAlerts: [],
  bankruptcyCreditLimit: DEFAULT_BANKRUPTCY_CREDIT_LIMIT,
  totalCreditsEarned: 0,
  totalElapsedSeconds: 0,
  visitedSystemIds: ['sol'],
  landedBodyIds: [],
  contractsCompletedCount: 0,
  endGameOutcome: null,
  activeLoans: [],
  totalLoanBorrowedCredits: 0,
};

/** Pending (not yet billed) maintenance for whole minutes accrued since the last hourly bill. */
export function pendingMaintenanceFor(elapsedSecondsSinceBill: number): number {
  const wholeMinutes = Math.floor(Math.max(0, elapsedSecondsSinceBill) / 60);
  return Math.round(((wholeMinutes * HOURLY_MAINTENANCE_COST_CR) / 60) * 100) / 100;
}

/** Seconds until the next hourly maintenance bill comes due. */
export function secondsUntilNextBill(state: GameState): number {
  return (
    MAINTENANCE_INTERVAL_SECONDS - (state.maintenanceElapsedSeconds % MAINTENANCE_INTERVAL_SECONDS)
  );
}

/**
 * Deterministic docking fee for one spaceport: Sol is free; elsewhere the fee
 * grows with distance from Sol (~5 CR near, ~75+ CR deep) plus seeded variance.
 */
export function dockingFeeForNode(
  originalSeed: string,
  node: Pick<StarNode, 'id' | 'x' | 'y' | 'hasSpaceport'>
): number {
  if (!node.hasSpaceport || node.id === 'sol') return 0;
  const distanceLY = travelLyFromMapLy(Math.hypot(node.x, node.y));
  const variance = createScopedRng(`${originalSeed}::docking-fee::${node.id}`)();
  return Math.max(1, Math.round(4 + distanceLY * 0.35 + variance * 5));
}

/** Everything the next hourly clock tick takes: maintenance plus the loan installments due by then. */
export function nextHourBillsCredits(state: GameState): number {
  return (
    HOURLY_MAINTENANCE_COST_CR +
    loanInstallmentsDueWithin(state.activeLoans, secondsUntilNextBill(state))
  );
}

/** Whole hours of runway left before the hourly bills (maintenance and loan payments) breach the bankruptcy limit. */
export function runwayHours(state: GameState): number {
  const headroom = state.credits - state.bankruptcyCreditLimit;
  const hourlyBills = HOURLY_MAINTENANCE_COST_CR + hourlyDebtServiceCredits(state.activeLoans);
  return Math.max(0, Math.floor(headroom / hourlyBills));
}

export function codexVictoryOutcome(): EndGameOutcome {
  return {
    outcome: 'CODEX_VICTORY',
    reason: 'CODEX_VICTORY',
    headline: 'Codex Complete',
    narrative:
      'All 118 elements logged. The Star Codex is yours, Captain — chart on in Endless Mode, or begin a new galaxy.',
  };
}

export function bankruptcyOutcome(): EndGameOutcome {
  return {
    outcome: 'BANKRUPTCY',
    reason: 'BANKRUPTCY',
    headline: 'Bankrupt',
    narrative:
      'The ship is repossessed, the crew has abandoned ship, and the cargo is seized against the debt. The run is over.',
  };
}

/** Move a state into the unified END_GAME phase with the given outcome. */
export function enterEndGame(state: GameState, outcome: EndGameOutcome): GameState {
  return { ...state, gamePhase: 'END_GAME', endGameOutcome: outcome, lastDiscovery: null };
}

interface LedgerInput {
  readonly kind: FinancialLedgerKind;
  readonly deltaCredits: number;
  readonly description: string;
  readonly systemId?: string;
  readonly timestampElapsedSeconds?: number;
  /** Borrowed principal is not earned income; loan origination passes false. */
  readonly countsAsEarned?: boolean;
}

/** The ledger is capped, so its length repeats; a taken id gets a numeric suffix. */
function uniqueLedgerEntryId(state: GameState, base: string): string {
  const taken = new Set(state.financialLedger.map((entry) => entry.id));
  const nextId = (suffix: number): string => {
    const id = `${base}-${String(suffix)}`;
    return taken.has(id) ? nextId(suffix + 1) : id;
  };
  return taken.has(base) ? nextId(2) : base;
}

/**
 * Apply a signed whole-credit delta and record it in the ledger atomically.
 * A zero delta records nothing. Positive income also grows `totalCreditsEarned`.
 */
export function applyCreditDelta(state: GameState, input: LedgerInput): GameState {
  const delta = Math.trunc(input.deltaCredits);
  if (delta === 0) return state;
  const credits = Math.floor(state.credits + delta);
  const entryTimestamp = Math.floor((input.timestampElapsedSeconds ?? state.elapsedSeconds) + 1e-6);
  const entry: FinancialLedgerEntry = {
    id: uniqueLedgerEntryId(
      state,
      `${input.kind}-${state.financialLedger.length}-${entryTimestamp}`
    ),
    timestampElapsedSeconds: entryTimestamp,
    kind: input.kind,
    deltaCredits: delta,
    balanceAfter: credits,
    systemId: input.systemId ?? state.currentLocationId,
    description: input.description,
  };
  return {
    ...state,
    credits,
    financialLedger: [...state.financialLedger, entry].slice(-MAX_FINANCIAL_LEDGER_ENTRIES),
    totalCreditsEarned:
      state.totalCreditsEarned + (delta > 0 && input.countsAsEarned !== false ? delta : 0),
  };
}

function systemNameOf(state: GameState, systemId: string): string {
  return lookup(state.universeNodes, systemId)?.name ?? systemId;
}

/** Which risk thresholds the balance currently sits in, worst first. */
function activeAlertKinds(state: GameState): readonly FinancialAlertKind[] {
  const balanceKind: FinancialAlertKind | null =
    state.credits < 0 && state.credits >= state.bankruptcyCreditLimit
      ? 'NEGATIVE_BALANCE'
      : state.credits >= 0 && state.credits < HOURLY_MAINTENANCE_COST_CR * 2
        ? 'LOW_BALANCE'
        : null;
  const finalBill: FinancialAlertKind | null =
    state.credits - nextHourBillsCredits(state) < state.bankruptcyCreditLimit
      ? 'FINAL_BILL_WARNING'
      : null;
  return [...(balanceKind ? [balanceKind] : []), ...(finalBill ? [finalBill] : [])];
}

function alertMessage(state: GameState, kind: FinancialAlertKind): string {
  switch (kind) {
    case 'LOW_BALANCE':
      return `Low balance: ${Math.floor(state.credits)} CR — less than two hourly maintenance bills (${HOURLY_MAINTENANCE_COST_CR} CR/hr) in hand.`;
    case 'NEGATIVE_BALANCE':
      return `Negative balance: ${Math.floor(state.credits)} CR. The bankruptcy limit is ${state.bankruptcyCreditLimit} CR.`;
    case 'FINAL_BILL_WARNING': {
      const seconds = secondsUntilNextBill(state);
      const loanBills = nextHourBillsCredits(state) - HOURLY_MAINTENANCE_COST_CR;
      const bills =
        loanBills > 0
          ? `hourly bills (maintenance plus ${loanBills} CR of loan payments)`
          : 'maintenance bill';
      return `Final bill warning: the next ${bills} in ${seconds}s will take you below ${state.bankruptcyCreditLimit} CR and end the run.`;
    }
  }
}

/**
 * Fire each newly-crossed risk threshold once. A kind leaves `triggeredFinancialAlertIds`
 * only when the balance recovers out of its band, so it can fire again on a later crossing.
 */
export function evaluateFinancialAlerts(
  state: GameState,
  timestampElapsedSeconds: number = state.elapsedSeconds
): GameState {
  const active = activeAlertKinds(state);
  const triggered = state.triggeredFinancialAlertIds.filter((id) =>
    active.some((kind) => kind === id)
  );
  const fresh = active.filter((kind) => !triggered.includes(kind));
  if (fresh.length === 0 && triggered.length === state.triggeredFinancialAlertIds.length) {
    return state;
  }
  const notices = fresh.map((kind): FinancialAlertNotice => {
    const base: FinancialAlertNotice = {
      id: `${kind}-${Math.floor(timestampElapsedSeconds)}`,
      kind,
      message: alertMessage(state, kind),
      triggeredAtElapsedSeconds: Math.floor(timestampElapsedSeconds),
    };
    return kind === 'FINAL_BILL_WARNING'
      ? { ...base, secondsUntilFinalBill: secondsUntilNextBill(state) }
      : base;
  });
  return {
    ...state,
    triggeredFinancialAlertIds: [...triggered, ...fresh],
    financialAlerts:
      notices.length === 0 ? state.financialAlerts : [...state.financialAlerts, ...notices],
  };
}

/** Bankruptcy: a balance below the limit ends the run at once. Never overrides a Codex victory already won. */
export function checkBankruptcy(state: GameState): GameState {
  if (state.gamePhase === 'END_GAME') return state;
  if (state.credits >= state.bankruptcyCreditLimit) return state;
  return enterEndGame(state, bankruptcyOutcome());
}

/**
 * Charge a spaceport's docking fee (Sol is free) as an expense, then re-evaluate
 * risk and bankruptcy. `timestampElapsedSeconds` is the arrival moment inside the
 * current advance, so the ledger entry is identical however the tick was split.
 */
export function applyDockingFee(
  state: GameState,
  systemId: string,
  timestampElapsedSeconds?: number
): GameState {
  const node = lookup(state.universeNodes, systemId);
  const fee = node?.dockingFeeCredits ?? 0;
  if (!node?.hasSpaceport || fee <= 0 || systemId === 'sol') return state;
  const charged = applyCreditDelta(state, {
    kind: 'DOCKING_FEE',
    deltaCredits: -fee,
    description: `Docking fee at ${node.name} (-${fee} CR)`,
    systemId,
    timestampElapsedSeconds,
  });
  return checkBankruptcy(evaluateFinancialAlerts(charged, timestampElapsedSeconds));
}

/** Record an arrival for the end-game summary; Sol is visited from the start. */
export function recordSystemVisit(state: GameState, systemId: string): GameState {
  return state.visitedSystemIds.includes(systemId)
    ? state
    : { ...state, visitedSystemIds: [...state.visitedSystemIds, systemId] };
}

/** Record a landing for the end-game summary. */
export function recordLanding(state: GameState, bodyId: string | null): GameState {
  if (!bodyId || state.landedBodyIds.includes(bodyId)) return state;
  return { ...state, landedBodyIds: [...state.landedBodyIds, bodyId] };
}

export interface FinancialClockResult {
  readonly state: GameState;
  /** Hours actually billed: a bankruptcy mid-advance stops the count there. */
  readonly hoursBilled: number;
  readonly maintenanceBilledCredits: number;
  /** Whole credits of scheduled loan payments deducted by this advance. */
  readonly loanPaidCredits: number;
}

/**
 * Advance the maintenance clock by `deltaSeconds`. Nothing is deducted minute by
 * minute: each crossed 3600s boundary bills one whole hourly rate, appends one
 * ledger entry, and re-evaluates alerts and bankruptcy, hour by hour, so a
 * multi-hour advance bills every due hour. The remainder carries forward.
 * Callers advance `elapsedSeconds` themselves (the contract clock), so ledger
 * timestamps are taken from `state.elapsedSeconds` at the start of the advance.
 */
export function advanceFinancialClock(
  state: GameState,
  deltaSeconds: number
): FinancialClockResult {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0 || state.gamePhase === 'END_GAME') {
    return { state, hoursBilled: 0, maintenanceBilledCredits: 0, loanPaidCredits: 0 };
  }
  const startElapsed = state.maintenanceElapsedSeconds;
  // Snap float residue at minute boundaries so a split tick bills exactly like one whole tick.
  const rawTotal = startElapsed + deltaSeconds;
  const nearestMinute = Math.round(rawTotal / 60) * 60;
  const total = Math.abs(rawTotal - nearestMinute) <= 1e-6 ? nearestMinute : rawTotal;
  const hoursBilled = Math.floor(total / MAINTENANCE_INTERVAL_SECONDS);
  const remainderSeconds = total - hoursBilled * MAINTENANCE_INTERVAL_SECONDS;
  const firstBillAfter = MAINTENANCE_INTERVAL_SECONDS - startElapsed;

  const initial: GameState = {
    ...state,
    maintenanceElapsedSeconds: remainderSeconds,
    pendingMaintenanceCredits: pendingMaintenanceFor(remainderSeconds),
  };
  const billHour = (
    current: GameState,
    hour: number,
    loanPaidCredits: number,
    agedSeconds: number
  ): {
    state: GameState;
    loanPaidCredits: number;
    agedSeconds: number;
    /** Hours actually billed before the run ended (bankruptcy stops the count early). */
    hoursBilled: number;
  } => {
    if (hour >= hoursBilled) {
      return { state: current, loanPaidCredits, agedSeconds, hoursBilled: hour };
    }
    const segmentSeconds = hour === 0 ? Math.max(0, firstBillAfter) : MAINTENANCE_INTERVAL_SECONDS;
    const billAtElapsedSeconds =
      state.elapsedSeconds + firstBillAfter + hour * MAINTENANCE_INTERVAL_SECONDS;
    const aged = ageLoans(current, segmentSeconds);
    const billedMaintenance = {
      ...aged,
      maintenanceElapsedSeconds: remainderSeconds,
      pendingMaintenanceCredits: pendingMaintenanceFor(remainderSeconds),
    };
    const afterCredit = applyCreditDelta(billedMaintenance, {
      kind: 'MAINTENANCE_BILL',
      deltaCredits: -HOURLY_MAINTENANCE_COST_CR,
      description: `Hourly maintenance at ${systemNameOf(billedMaintenance, billedMaintenance.currentLocationId)} (-${HOURLY_MAINTENANCE_COST_CR} CR)`,
      timestampElapsedSeconds: billAtElapsedSeconds,
    });
    const loansBilled = billDueLoans(applyCreditDelta, afterCredit, billAtElapsedSeconds);
    const paid = loanPaidCredits + loansBilled.loanPaidCredits;
    const afterAlerts = evaluateFinancialAlerts(loansBilled.state, billAtElapsedSeconds);
    const afterBankruptcy = checkBankruptcy(afterAlerts);
    if (afterBankruptcy.gamePhase === 'END_GAME') {
      return {
        state: afterBankruptcy,
        loanPaidCredits: paid,
        agedSeconds: agedSeconds + segmentSeconds,
        hoursBilled: hour + 1,
      };
    }
    return billHour(afterBankruptcy, hour + 1, paid, agedSeconds + segmentSeconds);
  };

  const run =
    hoursBilled === 0
      ? {
          // No full hour crossed: age loans once for the whole stretch and record
          // nothing billed, so the final reconciliation below is a no-op.
          state: evaluateFinancialAlerts(ageLoans(initial, deltaSeconds)),
          loanPaidCredits: 0,
          agedSeconds: deltaSeconds,
          hoursBilled: 0,
        }
      : billHour(initial, 0, 0, 0);
  const next =
    run.state.gamePhase === 'END_GAME'
      ? run.state
      : ageLoans(run.state, Math.max(0, deltaSeconds - run.agedSeconds));
  return {
    state: next,
    hoursBilled: run.hoursBilled,
    maintenanceBilledCredits: run.hoursBilled * HOURLY_MAINTENANCE_COST_CR,
    loanPaidCredits: run.loanPaidCredits,
  };
}

/** Dismiss one financial alert (or all when no id is given); the triggered flag survives until recovery. */
export function dismissFinancialAlert(state: GameState, alertId?: string): GameState {
  if (state.financialAlerts.length === 0) return state;
  const financialAlerts =
    alertId === undefined ? [] : state.financialAlerts.filter((alert) => alert.id !== alertId);
  return financialAlerts.length === state.financialAlerts.length
    ? state
    : { ...state, financialAlerts };
}

/** The dev-menu bankruptcy limit: a negative whole number, at most -1. */
export function normalizeBankruptcyLimit(value: unknown): number {
  const parsed = Math.floor(Number(value) || 0);
  return Math.min(-1, -Math.abs(parsed) || DEFAULT_BANKRUPTCY_CREDIT_LIMIT);
}
