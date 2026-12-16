/**
 * Spaceport bank plans for the Ship Co-Pilot: the read-only loan report, take and payoff
 * proposals, and opening or leaving the bank. Indices are 1-based in the order the `loans`
 * reply lists offers and active loans (StarBot's list convention). A proposal binds its
 * number to the offer or loan it named; confirmation plans again against live state and
 * that identity, so a list that shifted in between refuses the order instead of retargeting it.
 */
import { MAX_ACTIVE_LOANS } from '@/engine/constants';
import type { ActiveLoan, GameAction, GameState } from '@/engine/gameStateMachine.types';
import {
  getLoanPayoffBlocker,
  getLoanTakeBlocker,
  getPayoffReserve,
  type PayoffReserve,
} from '@/engine/gameStateMachine.loans';
import {
  getLoanPayoffCredits,
  getPortLoanOffers,
  remainingOwedCredits,
  totalOwedDebtCredits,
} from '@/engine/loans';
import { formatCredits } from '@/lib/game';
import { formatWholeNumber } from './formatNumber';
import { actionPlan, blockedPlan, readOnlyPlan, wrongScreen } from './copilotPlanSupport';
import type { CopilotPlan, LoanCommand } from './copilotTypes';

type Offer = ReturnType<typeof getPortLoanOffers>[number];

/** The item at a 1-based list position; no position, zero or past the end is none (never a wrap-around). */
function pickNumbered<T>(items: readonly T[], index: number | null): T | undefined {
  return index !== null && Number.isInteger(index) && index >= 1 ? items.at(index - 1) : undefined;
}

function offerLine(index: number, offer: Offer): string {
  const hourly = Math.round(offer.totalOwedCredits / offer.termHours);
  return `#${index} ${formatWholeNumber(offer.principalCredits)} CR over ${offer.termHours}h at ${Math.round(offer.interestRate * 100)}% (interest ${formatWholeNumber(offer.totalInterestCredits)} CR, about ${formatWholeNumber(hourly)} CR/hr)`;
}

function loanLine(state: GameState, index: number): string {
  const loan = state.activeLoans[index - 1];
  const accrued = Math.round(remainingOwedCredits(loan) - loan.remainingPrincipalCredits);
  return `#${index} principal left ${formatWholeNumber(loan.remainingPrincipalCredits)} CR, interest accrued ${formatWholeNumber(accrued)} CR — pay off ${formatWholeNumber(getLoanPayoffCredits(loan))} CR`;
}

const offerList = (offers: readonly Offer[]): string =>
  offers.map((offer, i) => `• ${offerLine(i + 1, offer)}`).join('\n');

const loanList = (state: GameState): string =>
  state.activeLoans.map((_, i) => `• ${loanLine(state, i + 1)}`).join('\n');

/** Cash left after a payoff, and a plain warning when it will not cover the next hour's bills. */
function reserveNote(reserve: PayoffReserve): string {
  const cash = `Cash after: ${formatWholeNumber(reserve.cashAfterCredits)} CR`;
  return reserve.coversNextHour
    ? `${cash}.`
    : `${cash} — not enough for the next hour's bills (${formatWholeNumber(reserve.nextHourBillsCredits)} CR).`;
}

/**
 * Bind a numbered pick to the offer or loan it named in `state`. A payoff that names no loan
 * binds to the only active loan, if there is exactly one; otherwise it stays unbound and the
 * planner asks which.
 */
export function bindLoanCommand(command: LoanCommand, state: GameState): LoanCommand {
  if (command.kind === 'loan_take') {
    const offer = pickNumbered(
      getPortLoanOffers(state, state.currentLocationId),
      command.offerIndex
    );
    return offer ? { ...command, offerId: offer.id } : command;
  }
  if (command.kind !== 'loan_payoff' || command.index === 'all') return command;
  const loan =
    command.index === null
      ? state.activeLoans.length === 1
        ? state.activeLoans[0]
        : undefined
      : pickNumbered(state.activeLoans, command.index);
  if (!loan) return command;
  return { kind: 'loan_payoff', index: state.activeLoans.indexOf(loan) + 1, loanId: loan.id };
}

/** What the captain owes, and (at a port) what this bank would lend today. */
export function planLoans(state: GameState): CopilotPlan {
  const lines: string[] = [];
  if (state.activeLoans.length === 0) {
    lines.push('You have no active bank loans.');
  } else {
    lines.push(
      `Active loans (${state.activeLoans.length} of ${MAX_ACTIVE_LOANS} slots):`,
      loanList(state),
      `Total debt: ${formatWholeNumber(Math.round(totalOwedDebtCredits(state)))} CR. Say "payoff loan <number>" or "payoff loan all" to settle early.`
    );
  }
  const offers = getPortLoanOffers(state, state.currentLocationId);
  if (offers.length > 0) {
    lines.push('', `Loans on offer here (say "take loan <number>"):`, offerList(offers));
  }
  return readOnlyPlan('Report bank loans', { text: lines.join('\n') });
}

function planLoanTake(state: GameState, command: LoanCommand & { kind: 'loan_take' }): CopilotPlan {
  const offers = getPortLoanOffers(state, state.currentLocationId);
  const offer =
    command.offerId === undefined
      ? pickNumbered(offers, command.offerIndex)
      : offers.find((candidate) => candidate.id === command.offerId);
  if (!offer) return blockedTake(offers, command);
  const number = offers.indexOf(offer) + 1;
  const summary = `Take loan #${number}: ${formatWholeNumber(offer.principalCredits)} CR over ${offer.termHours}h at ${Math.round(offer.interestRate * 100)}% (total owed ${formatWholeNumber(offer.totalOwedCredits)} CR, billed hourly)`;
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

/** Why a take cannot be planned: no bank here, an offer that left, a number past the list, or no number. */
function blockedTake(
  offers: readonly Offer[],
  command: LoanCommand & { kind: 'loan_take' }
): CopilotPlan {
  const summary = 'Take a bank loan';
  if (offers.length === 0) {
    return blockedPlan(
      summary,
      'Loans can only be taken at a Spaceport bank — this system has no bank. Dock at a spaceport first, then say "loans" to see its offers.'
    );
  }
  if (command.offerId !== undefined) {
    return blockedPlan(
      summary,
      `That loan offer is not available here any more. Offers here:\n${offerList(offers)}`
    );
  }
  if (command.offerIndex === null) {
    return blockedPlan(
      summary,
      `Which loan? Offers here:\n${offerList(offers)}\nSay "take loan <number>".`
    );
  }
  return blockedPlan(
    summary,
    `There is no loan offer #${command.offerIndex} here. Offers here:\n${offerList(offers)}`
  );
}

function planPayoffOne(state: GameState, loan: ActiveLoan): CopilotPlan {
  const number = state.activeLoans.indexOf(loan) + 1;
  const payoff = getLoanPayoffCredits(loan);
  const summary = `Pay off loan #${number} in full for ${formatWholeNumber(payoff)} CR (future interest waived). ${reserveNote(getPayoffReserve(state, [loan]))}`;
  const blocker = getLoanPayoffBlocker(state, loan);
  if (blocker !== null) return blockedPlan(summary, blocker);
  return actionPlan(
    state,
    summary,
    [{ type: 'PAYOFF_LOAN', payload: { loanId: loan.id } }],
    (next) => ({
      text: `Loan #${number} paid off. Credits now ${formatCredits(next.credits)} CR; ${next.activeLoans.length} active ${next.activeLoans.length === 1 ? 'loan' : 'loans'} remaining.`,
    })
  );
}

function planPayoffAll(state: GameState): CopilotPlan {
  const loans = state.activeLoans;
  const total = loans.reduce((sum, loan) => sum + getLoanPayoffCredits(loan), 0);
  const summary = `Pay off all ${loans.length} active loans for ${formatWholeNumber(total)} CR (future interest waived). ${reserveNote(getPayoffReserve(state, loans))}`;
  if (state.credits < total) {
    return blockedPlan(
      summary,
      `Paying off all ${loans.length} loans takes ${formatWholeNumber(total)} CR and you have ${formatWholeNumber(Math.floor(state.credits))} CR. Pay them off one at a time with "payoff loan <number>".`
    );
  }
  return actionPlan(
    state,
    summary,
    loans.map((loan): GameAction => ({ type: 'PAYOFF_LOAN', payload: { loanId: loan.id } })),
    (next) => ({
      text:
        next.activeLoans.length === 0
          ? `All loans paid off. Credits now ${formatCredits(next.credits)} CR.`
          : `Paid off ${loans.length - next.activeLoans.length} of ${loans.length} loans. Credits now ${formatCredits(next.credits)} CR.`,
    })
  );
}

function planLoanPayoff(
  state: GameState,
  command: LoanCommand & { kind: 'loan_payoff' }
): CopilotPlan {
  if (state.activeLoans.length === 0) {
    return blockedPlan('Pay off a loan', 'You have no active bank loans to pay off.');
  }
  if (command.index === 'all') return planPayoffAll(state);
  const loan =
    command.loanId === undefined
      ? pickNumbered(state.activeLoans, command.index)
      : state.activeLoans.find((candidate) => candidate.id === command.loanId);
  if (loan) return planPayoffOne(state, loan);
  const summary = 'Pay off a loan';
  if (command.loanId !== undefined) {
    return blockedPlan(summary, `That loan is already settled. You still owe:\n${loanList(state)}`);
  }
  if (command.index === null) {
    return blockedPlan(
      summary,
      `Which loan? You owe:\n${loanList(state)}\nSay "payoff loan <number>" or "payoff loan all".`
    );
  }
  return blockedPlan(
    summary,
    `You have ${state.activeLoans.length} active ${state.activeLoans.length === 1 ? 'loan' : 'loans'}, so there is no loan #${command.index}:\n${loanList(state)}`
  );
}

function planBankOpen(state: GameState): CopilotPlan {
  const intent = 'Open the spaceport bank';
  if (state.gamePhase === 'SPACEPORT_WELCOME') {
    return actionPlan(state, intent, [{ type: 'ENTER_BANK' }], () => ({
      text: 'Bank open. Say "loans" to see this port\'s offers.',
    }));
  }
  if (state.gamePhase === 'SPACEPORT_BANK') {
    return blockedPlan(intent, 'You are already in the bank.');
  }
  return blockedPlan(intent, wrongScreen(state, 'Dock first — say "port" — then open the bank.'));
}

function planBankLeave(state: GameState): CopilotPlan {
  const intent = 'Leave the bank';
  if (state.gamePhase !== 'SPACEPORT_BANK') {
    return blockedPlan(intent, wrongScreen(state, 'You are not in the bank.'));
  }
  return actionPlan(state, intent, [{ type: 'LEAVE_BANK' }], () => ({
    text: 'Back at the spaceport concourse.',
  }));
}

/** Resolve one bank command against `state`. */
export function planLoanCommand(command: LoanCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'loans':
      return planLoans(state);
    case 'bank_open':
      return planBankOpen(state);
    case 'bank_leave':
      return planBankLeave(state);
    case 'loan_take':
      return planLoanTake(state, command);
    case 'loan_payoff':
      return planLoanPayoff(state, command);
  }
}
