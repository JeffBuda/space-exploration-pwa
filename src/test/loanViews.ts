import type { LoanOffer } from '@/engine/gameStateMachine.types';
import type { ActiveLoanView, LoanOfferView } from '@/lib/loanView';

export const OFFER_500: LoanOffer = {
  id: 'sol-loan-1',
  systemId: 'sol',
  principalCredits: 500,
  interestRate: 0.12,
  termHours: 72,
  totalInterestCredits: 60,
  totalOwedCredits: 560,
};

export function makeOfferView(overrides: Partial<LoanOfferView> = {}): LoanOfferView {
  return { offer: OFFER_500, hourlyPaymentCredits: 8, takeBlocker: null, ...overrides };
}

export function makeLoanView(overrides: Partial<ActiveLoanView> = {}): ActiveLoanView {
  return {
    id: 'l1',
    number: 1,
    principalCredits: 400,
    termHours: 72,
    ratePercent: 10,
    remainingPrincipalCredits: 300,
    accruedInterestCredits: 15,
    payoffCredits: 315,
    payoffBlocker: null,
    reserve: { cashAfterCredits: 685, nextHourBillsCredits: 10, coversNextHour: true },
    ...overrides,
  };
}
