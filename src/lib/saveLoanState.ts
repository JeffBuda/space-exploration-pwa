import type { GameState } from '@/engine/gameStateMachine.types';
import { isFiniteNumber, isRecord, type UnknownRecord } from './saveGuards';

const LOAN_AMOUNT_KEYS = [
  'principalCredits',
  'interestRate',
  'totalInterestCredits',
  'totalOwedCredits',
  'remainingPrincipalCredits',
  'interestPaidCredits',
  'secondsSinceLastBill',
  'accruedSeconds',
  'pendingLoanCredits',
  'takenAtElapsedSeconds',
] as const;

const isNonNegative = (value: unknown): value is number => isFiniteNumber(value) && value >= 0;

/** A schedule the billing math can divide by: whole term hours, hours billed still inside the term. */
function hasLoanSchedule(loan: UnknownRecord): boolean {
  const { termHours, hoursBilled, principalCredits, remainingPrincipalCredits } = loan;
  const { totalInterestCredits, interestPaidCredits } = loan;
  return (
    isFiniteNumber(termHours) &&
    Number.isInteger(termHours) &&
    termHours >= 1 &&
    isFiniteNumber(hoursBilled) &&
    Number.isInteger(hoursBilled) &&
    hoursBilled >= 0 &&
    hoursBilled < termHours &&
    isFiniteNumber(remainingPrincipalCredits) &&
    isFiniteNumber(principalCredits) &&
    remainingPrincipalCredits <= principalCredits &&
    isFiniteNumber(interestPaidCredits) &&
    isFiniteNumber(totalInterestCredits) &&
    interestPaidCredits <= totalInterestCredits
  );
}

const isLoanShape = (value: unknown): boolean =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  typeof value.offerId === 'string' &&
  typeof value.systemId === 'string' &&
  LOAN_AMOUNT_KEYS.every((key) => isNonNegative(value[key])) &&
  hasLoanSchedule(value);

/**
 * Loans saved before ids were made unique can repeat an id (it came from the capped ledger
 * length); the later copy gets a numeric suffix so payoff and billing address one loan each.
 */
export function withUniqueLoanIds(loans: readonly unknown[]): readonly unknown[] {
  const seen = new Set<string>();
  return loans.map((loan) => {
    if (!isRecord(loan) || typeof loan.id !== 'string') return loan;
    let id = loan.id;
    for (let suffix = 2; seen.has(id); suffix += 1) id = `${loan.id}-${String(suffix)}`;
    seen.add(id);
    return id === loan.id ? loan : { ...loan, id };
  });
}

/** Shape check for the bank-loan block, run after `withFinancialDefaults` filled the gaps. */
export function isValidLoanState(state: Partial<GameState>): boolean {
  return (
    isNonNegative(state.totalLoanBorrowedCredits) &&
    Array.isArray(state.activeLoans) &&
    state.activeLoans.every(isLoanShape)
  );
}
