/**
 * Loan identity and loan-aware risk: unique ids even at a full ledger, scheduled
 * installments, the runway and final-bill warning that now count loan payments,
 * the billing grid, and what a payoff leaves in hand.
 */
import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { deepFreeze } from '@/test/deepFreeze';
import { HOURLY_MAINTENANCE_COST_CR, MAX_FINANCIAL_LEDGER_ENTRIES } from './constants';
import {
  applyCreditDelta,
  evaluateFinancialAlerts,
  nextHourBillsCredits,
  runwayHours,
} from './financials';
import { advanceHourlyEconomy } from './hourlyEconomy';
import { createInitialGameState } from './gameStateMachine';
import { getPayoffReserve } from './gameStateMachine.loans';
import type { ActiveLoan, FinancialLedgerEntry, GameState } from './gameStateMachine.types';
import {
  getPortLoanOffers,
  hourlyDebtServiceCredits,
  loanInstallmentsDueWithin,
  scheduledInstallment,
} from './loans';

function atBank(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState('loan-risk-seed'),
    gamePhase: 'SPACEPORT_BANK',
    credits: 0,
    ...overrides,
  };
}

function loan(overrides: Partial<ActiveLoan> = {}): ActiveLoan {
  return {
    id: 'sol-loan-1-0',
    offerId: 'sol-loan-1',
    systemId: 'sol',
    principalCredits: 240,
    interestRate: 0.1,
    termHours: 24,
    totalInterestCredits: 24,
    totalOwedCredits: 264,
    remainingPrincipalCredits: 240,
    interestPaidCredits: 0,
    hoursBilled: 0,
    secondsSinceLastBill: 0,
    accruedSeconds: 0,
    pendingLoanCredits: 0,
    takenAtElapsedSeconds: 0,
    ...overrides,
  };
}

function fullLedger(): readonly FinancialLedgerEntry[] {
  return Array.from({ length: MAX_FINANCIAL_LEDGER_ENTRIES }, (_, i) => ({
    id: `OTHER-${String(i)}-0`,
    timestampElapsedSeconds: 0,
    kind: 'OTHER' as const,
    deltaCredits: 1,
    balanceAfter: 1,
    systemId: 'sol',
    description: 'filler',
  }));
}

const take = (state: GameState, offerId: string): GameState =>
  gameReducer(state, { type: 'TAKE_LOAN', payload: { offerId } });

describe('loan identity with a full ledger', () => {
  it('gives two same-second takes of one offer different ids', () => {
    const state = atBank({ financialLedger: fullLedger() });
    const offerId = getPortLoanOffers(state, 'sol')[0].id;
    const twice = take(take(state, offerId), offerId);
    const ids = twice.activeLoans.map((active) => active.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it('pays off exactly one of two twin loans', () => {
    const state = atBank({ financialLedger: fullLedger() });
    const offerId = getPortLoanOffers(state, 'sol')[0].id;
    const twice = { ...take(take(state, offerId), offerId), credits: 5000 };
    const settled = gameReducer(twice, {
      type: 'PAYOFF_LOAN',
      payload: { loanId: twice.activeLoans[0].id },
    });
    expect(settled.activeLoans).toHaveLength(1);
    expect(settled.activeLoans[0].id).toBe(twice.activeLoans[1].id);
  });

  it('keeps ledger entry ids unique when several loans bill in one hour', () => {
    let state = atBank({ financialLedger: fullLedger(), credits: 100 });
    for (const delta of [-1, -1, -1]) {
      state = applyCreditDelta(state, {
        kind: 'LOAN_HOURLY_PAYMENT',
        deltaCredits: delta,
        description: 'twin payment',
        timestampElapsedSeconds: 3600,
      });
    }
    const ids = state.financialLedger.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('scheduled installments', () => {
  it('splits a mid-term bill into principal and interest and snaps the last one to zero', () => {
    expect(scheduledInstallment(loan())).toEqual({
      principalCredits: 10,
      interestCredits: 1,
      totalCredits: 11,
      closesLoan: false,
    });
    const last = scheduledInstallment(
      loan({ hoursBilled: 23, remainingPrincipalCredits: 11, interestPaidCredits: 22 })
    );
    expect(last).toEqual({
      principalCredits: 11,
      interestCredits: 2,
      totalCredits: 13,
      closesLoan: true,
    });
  });

  it('counts only the loans whose next bill lands within the window', () => {
    const due = loan({ id: 'due', secondsSinceLastBill: 3000 });
    const later = loan({ id: 'later', secondsSinceLastBill: 100 });
    expect(loanInstallmentsDueWithin([due, later], 600)).toBe(11);
    expect(loanInstallmentsDueWithin([due, later], 3500)).toBe(22);
    expect(loanInstallmentsDueWithin([], 3600)).toBe(0);
  });

  it('spreads what is still scheduled over the bills that remain', () => {
    expect(hourlyDebtServiceCredits([loan()])).toBe(11);
    expect(hourlyDebtServiceCredits([loan(), loan({ id: 'b' })])).toBe(22);
    expect(hourlyDebtServiceCredits([])).toBe(0);
  });

  it('writes the principal left into every hourly payment entry', () => {
    const state = atBank({ credits: 500, activeLoans: [loan()] });
    const billed = advanceHourlyEconomy(state, 3600).state;
    const entry = billed.financialLedger.find((row) => row.kind === 'LOAN_HOURLY_PAYMENT');
    expect(entry?.description).toContain('230 CR principal left');
  });
});

describe('loan-aware runway and final-bill warning', () => {
  it('lowers runway by the loan installments', () => {
    const clear = atBank({ credits: 100 });
    expect(runwayHours(clear)).toBe(40);
    expect(runwayHours({ ...clear, activeLoans: [loan()] })).toBe(12);
  });

  it('warns that the next hourly bills will end the run when loan payments tip it over', () => {
    const withLoan = atBank({
      credits: -90,
      activeLoans: [loan({ secondsSinceLastBill: 3600 })],
    });
    expect(nextHourBillsCredits(withLoan)).toBe(HOURLY_MAINTENANCE_COST_CR + 11);
    const alerts = evaluateFinancialAlerts(withLoan).financialAlerts;
    const final = alerts.find((alert) => alert.kind === 'FINAL_BILL_WARNING');
    expect(final?.message).toContain('loan payments');
    const without = evaluateFinancialAlerts({ ...withLoan, activeLoans: [] }).financialAlerts;
    expect(without.some((alert) => alert.kind === 'FINAL_BILL_WARNING')).toBe(false);
  });
});

describe('hours actually billed', () => {
  it('stops the count at a bankruptcy in the middle of a long catch-up', () => {
    const state = atBank({ credits: -85, activeLoans: [loan()] });
    const result = advanceHourlyEconomy(state, 10 * 3600);
    expect(result.state.gamePhase).toBe('END_GAME');
    expect(result.summary.hoursSettled).toBe(1);
    expect(result.summary.maintenanceExpenseCr).toBe(HOURLY_MAINTENANCE_COST_CR);
  });
});

describe('the billing grid', () => {
  it('bills a loan taken just after a boundary on the second boundary and closes it a bill later', () => {
    let state = atBank({
      credits: 100_000,
      hourlyRemainderSeconds: 1,
      activeLoans: [loan()],
    });
    const billsAt: number[] = [];
    let closedAt = 0;
    for (let step = 1; step <= 30 && closedAt === 0; step += 1) {
      const before = state.financialLedger.length;
      state = advanceHourlyEconomy(state, 3600).state;
      const loanRows = state.financialLedger
        .slice(before)
        .filter((row) => row.kind === 'LOAN_HOURLY_PAYMENT' || row.kind === 'LOAN_PAID_OFF');
      if (loanRows.length > 0) billsAt.push(step);
      if (state.activeLoans.length === 0) closedAt = step;
    }
    expect(billsAt[0]).toBe(2);
    expect(billsAt).toHaveLength(24);
    expect(closedAt).toBe(25);
  });
});

describe('payoff reserve', () => {
  const paying = loan({ id: 'paying' });
  const staying = loan({ id: 'staying', secondsSinceLastBill: 3600 });

  it('compares cash left after payoff with the next hour of bills from the loans that stay', () => {
    const state = atBank({ credits: 270, activeLoans: [paying, staying] });
    const reserve = getPayoffReserve(state, [paying]);
    expect(reserve.cashAfterCredits).toBe(270 - 240);
    expect(reserve.nextHourBillsCredits).toBe(HOURLY_MAINTENANCE_COST_CR + 11);
    expect(reserve.coversNextHour).toBe(true);
  });

  it('flags a payoff that leaves too little for the next hour', () => {
    const state = atBank({ credits: 250, activeLoans: [paying, staying] });
    const reserve = getPayoffReserve(state, [paying]);
    expect(reserve.cashAfterCredits).toBe(10);
    expect(reserve.coversNextHour).toBe(false);
  });

  it('counts only maintenance when every loan is paid off', () => {
    const state = deepFreeze(atBank({ credits: 600, activeLoans: [paying, staying] }));
    const reserve = getPayoffReserve(state, [paying, staying]);
    expect(reserve.nextHourBillsCredits).toBe(HOURLY_MAINTENANCE_COST_CR);
  });
});

describe('loans through a pirate loss', () => {
  it('keeps every loan and the borrowed total when the pirates take the cargo', () => {
    const taken = gameReducer(atBank({ credits: 100_000, cargo: { Fe: 4 } }), {
      type: 'TAKE_LOAN',
      payload: { offerId: 'sol-loan-1' },
    });
    const robbed = gameReducer(
      { ...taken, gamePhase: 'PIRATE_LOSS', activeHop: null },
      { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: { destinationHasSpaceport: true } }
    );
    expect(robbed.activeLoans).toEqual(taken.activeLoans);
    expect(robbed.totalLoanBorrowedCredits).toBe(taken.totalLoanBorrowedCredits);
    expect(robbed.cargo.Fe ?? 0).toBeLessThan(4);
  });
});
