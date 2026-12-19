/**
 * Spaceport bank handlers: enter/leave the bank, take a loan, pay one off
 * early. The engine re-derives the port catalog itself, so a tampered offer id
 * can never invent terms; the same offer may be taken repeatedly up to
 * `MAX_ACTIVE_LOANS`, and a new loan may pay off an old one. Pure and
 * copy-on-write, like every handler.
 */
import { HOURLY_MAINTENANCE_COST_CR, MAX_ACTIVE_LOANS } from './constants';
import { applyCreditDelta, evaluateFinancialAlerts, secondsUntilNextBill } from './financials';
import {
  LOAN_ORIGINATION_PHASES,
  getLoanPayoffCredits,
  getPortLoanOffers,
  loanInstallmentsDueWithin,
} from './loans';
import type { ActiveLoan, GameAction, GameState } from './gameStateMachine.types';

export function handleEnterBank(state: GameState): GameState {
  if (state.gamePhase !== 'SPACEPORT_WELCOME') return state;
  return { ...state, gamePhase: 'SPACEPORT_BANK' };
}

export function handleLeaveBank(state: GameState): GameState {
  if (state.gamePhase !== 'SPACEPORT_BANK') return state;
  return { ...state, gamePhase: 'SPACEPORT_WELCOME' };
}

/** Why a loan cannot be taken right now, or null when it can. */
export function getLoanTakeBlocker(state: GameState, offerId: string): string | null {
  if (!LOAN_ORIGINATION_PHASES.has(state.gamePhase)) {
    return 'Loans can only be taken at a Spaceport bank.';
  }
  if (state.activeLoans.length >= MAX_ACTIVE_LOANS) {
    return `Loan limit reached (${MAX_ACTIVE_LOANS} active loans). Pay one off first.`;
  }
  const offer = getPortLoanOffers(state, state.currentLocationId).find(
    (candidate) => candidate.id === offerId
  );
  if (!offer) return 'That loan offer is not available at this port.';
  return null;
}

/** A loan id no active loan holds; a repeat take in the same second gets a numeric suffix. */
function uniqueLoanId(state: GameState, offerId: string): string {
  const base = `${offerId}-${String(Math.floor(state.elapsedSeconds))}`;
  const taken = new Set(state.activeLoans.map((loan) => loan.id));
  const nextId = (suffix: number): string => {
    const id = `${base}-${String(suffix)}`;
    return taken.has(id) ? nextId(suffix + 1) : id;
  };
  return taken.has(base) ? nextId(2) : base;
}

export function handleTakeLoan(state: GameState, action: GameAction): GameState {
  if (action.type !== 'TAKE_LOAN') return state;
  const { offerId } = action.payload;
  if (getLoanTakeBlocker(state, offerId) !== null) return state;
  const offer = getPortLoanOffers(state, state.currentLocationId).find(
    (candidate) => candidate.id === offerId
  );
  if (!offer) return state;
  const loan: ActiveLoan = {
    id: uniqueLoanId(state, offer.id),
    offerId: offer.id,
    systemId: offer.systemId,
    principalCredits: offer.principalCredits,
    interestRate: offer.interestRate,
    termHours: offer.termHours,
    totalInterestCredits: offer.totalInterestCredits,
    totalOwedCredits: offer.totalOwedCredits,
    remainingPrincipalCredits: offer.principalCredits,
    interestPaidCredits: 0,
    hoursBilled: 0,
    secondsSinceLastBill: 0,
    accruedSeconds: 0,
    pendingLoanCredits: 0,
    takenAtElapsedSeconds: Math.floor(state.elapsedSeconds),
  };
  const credited = applyCreditDelta(state, {
    kind: 'LOAN_TAKEN',
    deltaCredits: offer.principalCredits,
    description: `Loan ${loan.id} taken at ${offer.systemId}: principal ${offer.principalCredits} CR, interest ${offer.totalInterestCredits} CR over ${offer.termHours}h (+${offer.principalCredits} CR)`,
    systemId: offer.systemId,
    countsAsEarned: false,
  });
  return evaluateFinancialAlerts({
    ...credited,
    activeLoans: [...state.activeLoans, loan],
    totalLoanBorrowedCredits: state.totalLoanBorrowedCredits + offer.principalCredits,
  });
}

/** Why a loan cannot be paid off right now, or null when it can. */
export function getLoanPayoffBlocker(state: GameState, loan: ActiveLoan): string | null {
  const payoff = getLoanPayoffCredits(loan);
  if (state.credits < payoff) {
    return `Payoff needs ${payoff} CR; you have ${Math.floor(state.credits)} CR.`;
  }
  if (state.credits < state.bankruptcyCreditLimit) {
    return `Payoff would breach the bankruptcy limit (${state.bankruptcyCreditLimit} CR).`;
  }
  return null;
}

/** What paying loans off leaves in hand, against the bills that land at the next hourly tick. */
export interface PayoffReserve {
  readonly cashAfterCredits: number;
  /** Maintenance plus the installments of the loans that stay open, due by the next boundary. */
  readonly nextHourBillsCredits: number;
  readonly coversNextHour: boolean;
}

export function getPayoffReserve(state: GameState, paying: readonly ActiveLoan[]): PayoffReserve {
  const payingIds = new Set(paying.map((loan) => loan.id));
  const staying = state.activeLoans.filter((loan) => !payingIds.has(loan.id));
  const payoff = paying.reduce((sum, loan) => sum + getLoanPayoffCredits(loan), 0);
  const cashAfterCredits = Math.floor(state.credits) - payoff;
  const nextHourBillsCredits =
    HOURLY_MAINTENANCE_COST_CR + loanInstallmentsDueWithin(staying, secondsUntilNextBill(state));
  return {
    cashAfterCredits,
    nextHourBillsCredits,
    coversNextHour: cashAfterCredits >= nextHourBillsCredits,
  };
}

export function handlePayoffLoan(state: GameState, action: GameAction): GameState {
  if (action.type !== 'PAYOFF_LOAN') return state;
  const { loanId } = action.payload;
  const loan = state.activeLoans.find((active) => active.id === loanId);
  if (!loan || getLoanPayoffBlocker(state, loan) !== null) return state;
  const payoff = getLoanPayoffCredits(loan);
  const withoutLoan: GameState = {
    ...state,
    activeLoans: state.activeLoans.filter((active) => active.id !== loanId),
  };
  const debited = applyCreditDelta(withoutLoan, {
    kind: 'LOAN_PAID_OFF',
    deltaCredits: -payoff,
    description: `Loan ${loan.id} paid off early: principal ${loan.principalCredits} CR (remaining ${loan.remainingPrincipalCredits} CR), interest ${loan.totalInterestCredits} CR (-${payoff} CR)`,
    systemId: loan.systemId,
  });
  return evaluateFinancialAlerts(debited);
}
