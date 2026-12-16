import { describe, expect, it } from 'vitest';
import { MAX_ACTIVE_LOANS } from '@/engine/constants';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getLoanPayoffCredits } from '@/engine/loans';
import { gameReducer } from '@/game/gameReducer';
import { buildActiveLoanViews, buildBankView } from './bankView';

const atBank = (credits = 5000): GameState => ({
  ...createInitialGameState('bank-view'),
  gamePhase: 'SPACEPORT_BANK',
  credits,
});

const take = (state: GameState, offerId = 'sol-loan-1'): GameState =>
  gameReducer(state, { type: 'TAKE_LOAN', payload: { offerId } });

describe('buildBankView', () => {
  it('lists the port offers with an hourly figure and no blocker while slots are free', () => {
    const bank = buildBankView(atBank());
    expect(bank.offers).toHaveLength(3);
    expect(bank.offers.every((view) => view.takeBlocker === null)).toBe(true);
    expect(bank.slotsLeft).toBe(MAX_ACTIVE_LOANS);
    const [first] = bank.offers;
    expect(first.hourlyPaymentCredits).toBe(
      Math.round(first.offer.totalOwedCredits / first.offer.termHours)
    );
  });

  it('gives every offer the engine reason once the loan cap is reached', () => {
    let state = atBank(100_000);
    for (let i = 0; i < MAX_ACTIVE_LOANS; i += 1) state = take(state);
    const bank = buildBankView(state);
    expect(bank.slotsLeft).toBe(0);
    expect(bank.offers.every((view) => view.takeBlocker?.includes('Loan limit reached'))).toBe(
      true
    );
  });
});

describe('buildActiveLoanViews', () => {
  it('numbers loans in list order with terms, payoff and the reserve left after paying', () => {
    const state = take(take(atBank(1000)), 'sol-loan-2');
    const views = buildActiveLoanViews(state);
    expect(views.map((view) => view.number)).toEqual([1, 2]);
    expect(views[0].id).toBe(state.activeLoans[0].id);
    expect(views[0].ratePercent).toBe(Math.round(state.activeLoans[0].interestRate * 100));
    expect(views[0].payoffCredits).toBe(getLoanPayoffCredits(state.activeLoans[0]));
    expect(views[0].reserve.cashAfterCredits).toBe(
      Math.floor(state.credits) - views[0].payoffCredits
    );
  });

  it('carries the engine reason a payoff is unavailable', () => {
    const broke = { ...take(atBank(1000)), credits: 5 };
    const [view] = buildActiveLoanViews(broke);
    expect(view.payoffBlocker).toContain('Payoff needs');
  });

  it('flags a payoff that leaves too little for the next hour', () => {
    const state = take(atBank(1000));
    const payoff = getLoanPayoffCredits(state.activeLoans[0]);
    const tight = { ...state, credits: payoff + 1 };
    const [view] = buildActiveLoanViews(tight);
    expect(view.payoffBlocker).toBeNull();
    expect(view.reserve.coversNextHour).toBe(false);
  });
});
