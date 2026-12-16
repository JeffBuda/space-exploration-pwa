/**
 * What the loan screens show, shaped by the app layer from engine selectors so the components
 * only render. Money is whole credits; a `*Blocker` is the engine's own reason an action is
 * unavailable, shown beside the disabled button.
 */
import type { LoanOffer } from '@/engine/gameStateMachine.types';

export interface LoanOfferView {
  readonly offer: LoanOffer;
  /** Average hourly installment over the term, for display. */
  readonly hourlyPaymentCredits: number;
  /** Why Take Loan is unavailable, or null when it is offered. */
  readonly takeBlocker: string | null;
}

/** What paying a loan off leaves in hand against the next hour's bills. */
export interface PayoffReserveView {
  readonly cashAfterCredits: number;
  readonly nextHourBillsCredits: number;
  readonly coversNextHour: boolean;
}

export interface ActiveLoanView {
  readonly id: string;
  /** 1-based position in the loan list: the number StarBot takes ("payoff loan 2"). */
  readonly number: number;
  readonly principalCredits: number;
  readonly termHours: number;
  readonly ratePercent: number;
  readonly remainingPrincipalCredits: number;
  /** Interest accrued but not yet settled by an hourly bill. */
  readonly accruedInterestCredits: number;
  /** Full early-payoff price today. */
  readonly payoffCredits: number;
  /** Why Pay Balance is unavailable, or null when it is offered. */
  readonly payoffBlocker: string | null;
  readonly reserve: PayoffReserveView;
}
