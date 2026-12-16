/**
 * View models for the Spaceport bank screen and the Game tab's loan list,
 * built from engine selectors so the components only render. All money math
 * (payoff amounts, accrued interest, affordability) is the engine's.
 */
import { MAX_ACTIVE_LOANS } from '@/engine/constants';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getLoanPayoffCredits, getPortLoanOffers, remainingOwedCredits } from '@/engine/loans';
import {
  getLoanPayoffBlocker,
  getLoanTakeBlocker,
  getPayoffReserve,
} from '@/engine/gameStateMachine.loans';
import type { ActiveLoanView, LoanOfferView } from '@/lib/loanView';

export interface BankView {
  readonly offers: readonly LoanOfferView[];
  readonly activeCount: number;
  readonly maxActive: number;
  readonly slotsLeft: number;
}

export function buildBankView(state: GameState): BankView {
  const offers = getPortLoanOffers(state, state.currentLocationId).map((offer) => ({
    offer,
    hourlyPaymentCredits: Math.round(offer.totalOwedCredits / offer.termHours),
    takeBlocker: getLoanTakeBlocker(state, offer.id),
  }));
  return {
    offers,
    activeCount: state.activeLoans.length,
    maxActive: MAX_ACTIVE_LOANS,
    slotsLeft: MAX_ACTIVE_LOANS - state.activeLoans.length,
  };
}

export function buildActiveLoanViews(state: GameState): readonly ActiveLoanView[] {
  return state.activeLoans.map((loan, index) => ({
    id: loan.id,
    number: index + 1,
    principalCredits: loan.principalCredits,
    termHours: loan.termHours,
    ratePercent: Math.round(loan.interestRate * 100),
    remainingPrincipalCredits: loan.remainingPrincipalCredits,
    accruedInterestCredits: Math.round(remainingOwedCredits(loan) - loan.remainingPrincipalCredits),
    payoffCredits: getLoanPayoffCredits(loan),
    payoffBlocker: getLoanPayoffBlocker(state, loan),
    reserve: getPayoffReserve(state, [loan]),
  }));
}
