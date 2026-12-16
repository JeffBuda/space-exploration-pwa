/**
 * Spaceport bank loan plans for the Ship Co-Pilot: the read-only loan report
 * plus take/payoff proposals resolved against live state. Indices are 1-based
 * in the order the `loans` reply lists offers and active loans (StarBot's
 * list convention). Mutations go through the session's confirmation flow and
 * are re-planned on confirmation, so an offer or balance that changed hands
 * in between is re-validated before anything dispatches.
 */
import { MAX_ACTIVE_LOANS } from '@/engine/constants';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { getLoanPayoffBlocker, getLoanTakeBlocker } from '@/engine/gameStateMachine.loans';
import {
  getLoanPayoffCredits,
  getPortLoanOffers,
  remainingOwedCredits,
  totalOwedDebtCredits,
} from '@/engine/loans';
import { formatCredits } from '@/lib/game';
import { formatWholeNumber } from './formatNumber';
import { actionPlan, blockedPlan, readOnlyPlan } from './copilotPlanSupport';
import type { CopilotPlan, LoanCommand } from './copilotTypes';

function offerLine(index: number, offer: ReturnType<typeof getPortLoanOffers>[number]): string {
  const hourly = Math.round(offer.totalOwedCredits / offer.termHours);
  return `#${index} ${formatWholeNumber(offer.principalCredits)} CR over ${offer.termHours}h at ${Math.round(offer.interestRate * 100)}% (interest ${formatWholeNumber(offer.totalInterestCredits)} CR, about ${formatWholeNumber(hourly)} CR/hr)`;
}

function loanLine(state: GameState, index: number): string {
  const loan = state.activeLoans[index - 1];
  const accrued = Math.round(remainingOwedCredits(loan) - loan.remainingPrincipalCredits);
  return `#${index} principal left ${formatWholeNumber(loan.remainingPrincipalCredits)} CR, interest accrued ${formatWholeNumber(accrued)} CR — pay off ${formatWholeNumber(getLoanPayoffCredits(loan))} CR`;
}

/** What the captain owes, and (at a port) what this bank would lend today. */
export function planLoans(state: GameState): CopilotPlan {
  const lines: string[] = [];
  if (state.activeLoans.length === 0) {
    lines.push('You have no active bank loans.');
  } else {
    lines.push(
      `Active loans (${state.activeLoans.length} of ${MAX_ACTIVE_LOANS} slots):`,
      ...state.activeLoans.map((_, i) => `• ${loanLine(state, i + 1)}`),
      `Total debt: ${formatWholeNumber(Math.round(totalOwedDebtCredits(state)))} CR. Say "payoff loan <number>" or "payoff loan all" to settle early.`
    );
  }
  const offers = getPortLoanOffers(state, state.currentLocationId);
  if (offers.length > 0) {
    lines.push(
      '',
      `Loans on offer here (say "take loan <number>"):`,
      ...offers.map((offer, i) => `• ${offerLine(i + 1, offer)}`)
    );
  }
  return readOnlyPlan('Report bank loans', { text: lines.join('\n') });
}

function planLoanTake(state: GameState, offerIndex: number): CopilotPlan {
  const offers = getPortLoanOffers(state, state.currentLocationId);
  const offer = offers.at(offerIndex - 1);
  const summary = offer
    ? `Take loan #${offerIndex}: ${formatWholeNumber(offer.principalCredits)} CR over ${offer.termHours}h at ${Math.round(offer.interestRate * 100)}% (total owed ${formatWholeNumber(offer.totalOwedCredits)} CR, billed hourly)`
    : 'Take a bank loan';
  if (!offer) {
    return blockedPlan(
      summary,
      offers.length === 0
        ? 'Loans can only be taken at a Spaceport bank — this system has no bank. Dock at a spaceport first, then say "loans" to see its offers.'
        : `There is no loan offer #${offerIndex} here. Offers here:\n${offers.map((o, i) => `• ${offerLine(i + 1, o)}`).join('\n')}`
    );
  }
  const blocker = getLoanTakeBlocker(state, offer.id);
  if (blocker !== null) return blockedPlan(summary, blocker);
  const actions: readonly GameAction[] =
    state.gamePhase === 'SPACEPORT_WELCOME'
      ? [{ type: 'ENTER_BANK' }, { type: 'TAKE_LOAN', payload: { offerId: offer.id } }]
      : [{ type: 'TAKE_LOAN', payload: { offerId: offer.id } }];
  return actionPlan(state, summary, [...actions], (next) => ({
    text: `Loan taken: +${formatWholeNumber(offer.principalCredits)} CR (Credits: ${formatCredits(next.credits)} CR). It bills hourly over ${offer.termHours}h; settle it any time from the Game tab with Pay Balance.`,
  }));
}

function planLoanPayoff(state: GameState, index: number | 'all'): CopilotPlan {
  if (state.activeLoans.length === 0) {
    return blockedPlan('Pay off a loan', 'You have no active bank loans to pay off.');
  }
  if (index !== 'all') {
    const loan = state.activeLoans.at(index - 1);
    if (!loan) {
      return blockedPlan(
        'Pay off a loan',
        `You have ${state.activeLoans.length} active ${state.activeLoans.length === 1 ? 'loan' : 'loans'}, so there is no loan #${index}:\n${state.activeLoans.map((_, i) => `• ${loanLine(state, i + 1)}`).join('\n')}`
      );
    }
    const summary = `Pay off loan #${index} in full for ${formatWholeNumber(getLoanPayoffCredits(loan))} CR (future interest waived)`;
    const blocker = getLoanPayoffBlocker(state, loan);
    if (blocker !== null) return blockedPlan(summary, blocker);
    return actionPlan(
      state,
      summary,
      [{ type: 'PAYOFF_LOAN', payload: { loanId: loan.id } }],
      (next) => ({
        text: `Loan #${index} paid off. Credits now ${formatCredits(next.credits)} CR; ${next.activeLoans.length} active ${next.activeLoans.length === 1 ? 'loan' : 'loans'} remaining.`,
      })
    );
  }
  const total = state.activeLoans.reduce((sum, loan) => sum + getLoanPayoffCredits(loan), 0);
  const summary = `Pay off all ${state.activeLoans.length} active loans for ${formatWholeNumber(total)} CR (future interest waived)`;
  for (let i = 0; i < state.activeLoans.length; i += 1) {
    const blocker = getLoanPayoffBlocker(state, state.activeLoans[i]);
    if (blocker !== null) {
      return blockedPlan(summary, `I can't pay off loan #${i + 1} yet: ${blocker}`);
    }
  }
  return actionPlan(
    state,
    summary,
    state.activeLoans.map((loan): GameAction => ({
      type: 'PAYOFF_LOAN',
      payload: { loanId: loan.id },
    })),
    (next) => ({
      text: `All loans paid off. Credits now ${formatCredits(next.credits)} CR.`,
    })
  );
}

/** Resolve one loan command against `state`. */
export function planLoanCommand(command: LoanCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'loans':
      return planLoans(state);
    case 'loan_take':
      return planLoanTake(state, command.offerIndex);
    case 'loan_payoff':
      return planLoanPayoff(state, command.index);
  }
}
