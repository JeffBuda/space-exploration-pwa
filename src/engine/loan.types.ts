/**
 * Spaceport bank loan types: deterministic offers and loans taken from them, aged by the shared
 * financial clock. Split out of `gameStateMachine.types` so that file stays within its size
 * budget; that file re-exports these names. Pure types.
 */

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
