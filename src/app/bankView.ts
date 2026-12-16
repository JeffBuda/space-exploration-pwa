/**
 * View models for the Spaceport bank screen and the Game tab's loan list,
 * built from engine selectors so the components only render. All money math
 * (payoff amounts, accrued interest, affordability) is the engine's.
 */
import { MAX_ACTIVE_LOANS } from '@/engine/constants';
import type { ActiveLoan, GameState, LoanOffer } from '@/engine/gameStateMachine.types';
import { getLoanPayoffCredits, getPortLoanOffers, remainingOwedCredits } from '@/engine/loans';
import { getLoanPayoffBlocker } from '@/engine/gameStateMachine.loans';

export interface LoanOfferView {
  readonly offer: LoanOffer;
  /** Average hourly instalment over the term, for display (whole credits). */
  readonly hourlyPaymentCredits: number;
  readonly canTake: boolean;
}

export interface BankView {
  readonly offers: readonly LoanOfferView[];
  readonly activeCount: number;
  readonly maxActive: number;
  readonly slotsLeft: number;
}

export function buildBankView(state: GameState): BankView {
  const canTake = state.activeLoans.length < MAX_ACTIVE_LOANS;
  const offers = getPortLoanOffers(state, state.currentLocationId).map((offer) => ({
    offer,
    hourlyPaymentCredits: Math.round(offer.totalOwedCredits / offer.termHours),
    canTake,
  }));
  return {
    offers,
    activeCount: state.activeLoans.length,
    maxActive: MAX_ACTIVE_LOANS,
    slotsLeft: MAX_ACTIVE_LOANS - state.activeLoans.length,
  };
}

export interface ActiveLoanView {
  readonly loan: ActiveLoan;
  /** Remaining principal (whole credits still to repay). */
  readonly remainingPrincipalCredits: number;
  /** Interest accrued but not yet settled by an hourly bill (whole credits, rounded). */
  readonly accruedInterestCredits: number;
  /** Full early-payoff price today. */
  readonly payoffCredits: number;
  readonly canPayoff: boolean;
}

export function buildActiveLoanViews(state: GameState): readonly ActiveLoanView[] {
  return state.activeLoans.map((loan) => ({
    loan,
    remainingPrincipalCredits: loan.remainingPrincipalCredits,
    accruedInterestCredits: Math.round(remainingOwedCredits(loan) - loan.remainingPrincipalCredits),
    payoffCredits: getLoanPayoffCredits(loan),
    canPayoff: getLoanPayoffBlocker(state, loan) === null,
  }));
}
