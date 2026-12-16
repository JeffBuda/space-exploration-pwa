/**
 * Spaceport bank loans: the deterministic per-port offer catalog, simple
 * fixed-term interest math, and on-demand net-worth valuation. Pure and
 * copy-on-write — the hourly billing that settles loans lives in
 * `financials.ts` beside the maintenance clock it shares an hour grid with.
 *
 * A loan's interest is simple over its whole term (`round(principal * rate)`),
 * fixed at origination: `totalOwed = principal + totalInterest` amortizes to
 * zero over `termHours` hourly bills. Interest accrues linearly per second, so
 * an early payoff owes remaining principal plus interest accrued to date
 * (including the partial minute since the last bill) and waives the rest.
 */
import { getPortMarket } from '@/lib/market';
import { lookup } from '@/lib/records';
import { createScopedRng, randomIntInclusive } from './codexNaming';
import {
  FALLBACK_STATIC_AVERAGE_CREDITS,
  LOAN_INTEREST_RATE_MAX,
  LOAN_INTEREST_RATE_MIN,
  LOAN_OFFERS_PER_PORT,
  LOAN_PRINCIPAL_MAX_CREDITS,
  LOAN_PRINCIPAL_MIN_CREDITS,
  LOAN_TERM_HOURS_OPTIONS,
  MAINTENANCE_INTERVAL_SECONDS,
} from './constants';
import type {
  ActiveLoan,
  FinancialLedgerKind,
  GameState,
  LoanOffer,
} from './gameStateMachine.types';

/** Phases from which a loan may be taken: docked at a spaceport, at its bank or hub. */
export const LOAN_ORIGINATION_PHASES: ReadonlySet<GameState['gamePhase']> = new Set([
  'SPACEPORT_WELCOME',
  'SPACEPORT_BANK',
]);

/**
 * The deterministic loan catalog of one port, seeded from
 * `originalSeed::bank::<systemId>` so every port shops differently and the same
 * port always quotes the same offers. Empty away from a spaceport.
 */
export function getPortLoanOffers(
  stateOrSeed: Pick<GameState, 'originalSeed' | 'universeNodes'>,
  systemId: string
): readonly LoanOffer[] {
  const node = lookup(stateOrSeed.universeNodes, systemId);
  if (!node?.hasSpaceport) return [];
  const rng = createScopedRng(`${stateOrSeed.originalSeed}::bank::${systemId}`);
  const rateSpan = Math.round((LOAN_INTEREST_RATE_MAX - LOAN_INTEREST_RATE_MIN) * 100);
  return Array.from({ length: LOAN_OFFERS_PER_PORT }, (_, index) => {
    const principalCredits = randomIntInclusive(
      rng,
      LOAN_PRINCIPAL_MIN_CREDITS,
      LOAN_PRINCIPAL_MAX_CREDITS
    );
    const termHours = LOAN_TERM_HOURS_OPTIONS[Math.floor(rng() * LOAN_TERM_HOURS_OPTIONS.length)];
    const interestRate =
      (Math.round(LOAN_INTEREST_RATE_MIN * 100) + Math.floor(rng() * (rateSpan + 1))) / 100;
    const totalInterestCredits = Math.round(principalCredits * interestRate);
    return {
      id: `${systemId}-loan-${index + 1}`,
      systemId,
      principalCredits,
      interestRate,
      termHours,
      totalInterestCredits,
      totalOwedCredits: principalCredits + totalInterestCredits,
    };
  });
}

function termSeconds(loan: ActiveLoan): number {
  return loan.termHours * MAINTENANCE_INTERVAL_SECONDS;
}

/** Interest accrued to date (linear per second, capped at the term), before hourly settlement. */
export function accruedInterestCredits(loan: ActiveLoan): number {
  const elapsed = Math.min(Math.max(0, loan.accruedSeconds), termSeconds(loan));
  return (loan.totalInterestCredits * elapsed) / termSeconds(loan);
}

/** Accrued interest not yet settled by an hourly bill. */
export function unpaidAccruedInterestCredits(loan: ActiveLoan): number {
  return Math.max(0, accruedInterestCredits(loan) - loan.interestPaidCredits);
}

/** Everything still owed on a loan: remaining principal plus unpaid accrued interest. */
export function remainingOwedCredits(loan: ActiveLoan): number {
  return loan.remainingPrincipalCredits + unpaidAccruedInterestCredits(loan);
}

/**
 * What an early payoff costs right now: remaining principal plus interest
 * accrued to date (partial minutes included), rounded up to whole credits.
 * Future unearned interest is waived. At the term's end this is exactly the
 * final scheduled payment.
 */
export function getLoanPayoffCredits(loan: ActiveLoan): number {
  return Math.max(0, Math.ceil(remainingOwedCredits(loan) - 1e-6));
}

/** Scheduled charges accrued since the loan's last hourly bill, mirroring pending maintenance. */
export function computePendingLoanCredits(loan: ActiveLoan): number {
  const prorated =
    (loan.totalOwedCredits * Math.min(loan.secondsSinceLastBill, termSeconds(loan))) /
    termSeconds(loan);
  return Math.round(Math.min(prorated, remainingOwedCredits(loan)) * 100) / 100;
}

/** Age every loan by `deltaSeconds`, refreshing its pending charge; loans are never dropped here. */
export function ageLoans(state: GameState, deltaSeconds: number): GameState {
  if (deltaSeconds <= 0 || state.activeLoans.length === 0) return state;
  const activeLoans = state.activeLoans.map((loan) => {
    const aged: ActiveLoan = {
      ...loan,
      accruedSeconds: loan.accruedSeconds + deltaSeconds,
      secondsSinceLastBill: loan.secondsSinceLastBill + deltaSeconds,
    };
    return { ...aged, pendingLoanCredits: computePendingLoanCredits(aged) };
  });
  return { ...state, activeLoans };
}

/** Cumulative principal due after `hours` hourly bills (whole credits, exact at the term). */
export function principalDueAfterCredits(loan: ActiveLoan, hours: number): number {
  if (hours >= loan.termHours) return loan.principalCredits;
  return Math.round((loan.principalCredits * hours) / loan.termHours);
}

/** Cumulative interest due after `hours` hourly bills (whole credits, exact at the term). */
export function interestDueAfterCredits(loan: ActiveLoan, hours: number): number {
  if (hours >= loan.termHours) return loan.totalInterestCredits;
  return Math.round((loan.totalInterestCredits * hours) / loan.termHours);
}

/** Total debt across every active loan (remaining principal plus unpaid accrued interest). */
export function totalOwedDebtCredits(state: Pick<GameState, 'activeLoans'>): number {
  return state.activeLoans.reduce((sum, loan) => sum + remainingOwedCredits(loan), 0);
}

/**
 * The static average price of one element: the mean of every spaceport's
 * bid/ask midpoint, derived on demand from the generated port prices. Falls
 * back to a constant when no port quotes the symbol.
 */
export function getStaticAverageElementPrice(
  universe: Pick<GameState, 'universeNodes'>,
  symbol: string
): number {
  const midpoints = Object.values(universe.universeNodes)
    .filter((node) => node.hasSpaceport)
    .flatMap((node) => {
      const quote = lookup(getPortMarket(node.id).prices, symbol);
      return quote ? [(quote.bid + quote.ask) / 2] : [];
    });
  if (midpoints.length === 0) return FALLBACK_STATIC_AVERAGE_CREDITS;
  return (
    Math.round((midpoints.reduce((sum, price) => sum + price, 0) / midpoints.length) * 100) / 100
  );
}

/** Cargo valued at static average prices (what the hold is worth on paper). */
export function cargoValueAtStaticAverages(state: GameState): number {
  return Object.entries(state.cargo).reduce(
    (sum, [symbol, quantity]) =>
      sum + getStaticAverageElementPrice(state, symbol) * Math.max(0, quantity),
    0
  );
}

/**
 * On-demand net worth: credits on hand (negative balances count against)
 * plus cargo at static averages, minus every credit of loan debt still owed.
 */
export function getNetWorth(state: GameState): number {
  return (
    Math.round(
      (state.credits + cargoValueAtStaticAverages(state) - totalOwedDebtCredits(state)) * 100
    ) / 100
  );
}

/** A signed ledger movement for a loan bill; the financial clock supplies the applier. */
export interface LoanLedgerDelta {
  readonly kind: FinancialLedgerKind;
  readonly deltaCredits: number;
  readonly description: string;
  readonly systemId?: string;
  readonly timestampElapsedSeconds?: number;
}

/** Applies a loan ledger delta and returns the new state (the financial clock's `applyCreditDelta`). */
export type ApplyLoanDelta = (state: GameState, input: LoanLedgerDelta) => GameState;

/** Settle one hourly loan bill; the final bill snaps any rounding remainder to zero and closes the loan. */
function billLoanHour(
  applyDelta: ApplyLoanDelta,
  state: GameState,
  loan: ActiveLoan,
  timestampElapsedSeconds: number
): { readonly state: GameState; readonly paidCredits: number } {
  const hours = loan.hoursBilled + 1;
  if (hours >= loan.termHours) {
    const payment =
      loan.remainingPrincipalCredits + (loan.totalInterestCredits - loan.interestPaidCredits);
    const withoutLoan: GameState = {
      ...state,
      activeLoans: state.activeLoans.filter((active) => active.id !== loan.id),
    };
    if (payment <= 0) return { state: withoutLoan, paidCredits: 0 };
    const paid = applyDelta(withoutLoan, {
      kind: 'LOAN_PAID_OFF',
      deltaCredits: -payment,
      description: `Loan ${loan.id} paid off (final scheduled payment): principal ${loan.principalCredits} CR, interest ${loan.totalInterestCredits} CR (-${payment} CR)`,
      systemId: loan.systemId,
      timestampElapsedSeconds,
    });
    return { state: paid, paidCredits: payment };
  }
  const principalPart =
    principalDueAfterCredits(loan, hours) -
    (loan.principalCredits - loan.remainingPrincipalCredits);
  const interestPart = interestDueAfterCredits(loan, hours) - loan.interestPaidCredits;
  const payment = Math.max(0, principalPart + interestPart);
  const settled: ActiveLoan = {
    ...loan,
    hoursBilled: hours,
    remainingPrincipalCredits: loan.remainingPrincipalCredits - principalPart,
    interestPaidCredits: loan.interestPaidCredits + interestPart,
    secondsSinceLastBill: loan.secondsSinceLastBill - MAINTENANCE_INTERVAL_SECONDS,
  };
  const updated: GameState = {
    ...state,
    activeLoans: state.activeLoans.map((active) =>
      active.id === loan.id
        ? { ...settled, pendingLoanCredits: computePendingLoanCredits(settled) }
        : active
    ),
  };
  if (payment <= 0) return { state: updated, paidCredits: 0 };
  const paidState = applyDelta(updated, {
    kind: 'LOAN_HOURLY_PAYMENT',
    deltaCredits: -payment,
    description: `Loan ${loan.id} hourly payment: principal ${principalPart} CR, interest ${interestPart} CR (-${payment} CR)`,
    systemId: loan.systemId,
    timestampElapsedSeconds,
  });
  return { state: paidState, paidCredits: payment };
}

/** Bill every loan hour that came due in the segment that just ended, in origination order. */
export function billDueLoans(
  applyDelta: ApplyLoanDelta,
  state: GameState,
  timestampElapsedSeconds: number
): { readonly state: GameState; readonly loanPaidCredits: number } {
  let next = state;
  let loanPaidCredits = 0;
  for (const original of state.activeLoans) {
    for (;;) {
      const loan = next.activeLoans.find((active) => active.id === original.id);
      if (!loan || loan.secondsSinceLastBill < MAINTENANCE_INTERVAL_SECONDS) break;
      const billed = billLoanHour(applyDelta, next, loan, timestampElapsedSeconds);
      next = billed.state;
      loanPaidCredits += billed.paidCredits;
    }
  }
  return { state: next, loanPaidCredits };
}
