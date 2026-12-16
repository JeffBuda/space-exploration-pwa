import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { exportSave, importSave } from '@/lib/persistence';
import { deepFreeze } from '@/test/deepFreeze';
import {
  FALLBACK_STATIC_AVERAGE_CREDITS,
  HOURLY_MAINTENANCE_COST_CR,
  MAX_ACTIVE_LOANS,
} from './constants';
import { advanceFinancialClock } from './financials';
import { createInitialGameState } from './gameStateMachine';
import type { ActiveLoan, GameState } from './gameStateMachine.types';
import {
  accruedInterestCredits,
  cargoValueAtStaticAverages,
  getLoanPayoffCredits,
  getNetWorth,
  getPortLoanOffers,
  getStaticAverageElementPrice,
  interestDueAfterCredits,
  principalDueAfterCredits,
  remainingOwedCredits,
  totalOwedDebtCredits,
} from './loans';
import { resolveOfflineProgression } from './offlineProgression';

function base(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState('loans-test-seed'),
    gamePhase: 'SPACEPORT_BANK',
    credits: 500,
    ...overrides,
  };
}

function tick(state: GameState, deltaSeconds: number): GameState {
  return gameReducer(state, {
    type: 'TICK',
    payload: { deltaMs: deltaSeconds * 1000, deltaSeconds },
  });
}

const solOffers = (state: GameState) => getPortLoanOffers(state, 'sol');

function takeFirstLoan(state: GameState): GameState {
  return gameReducer(state, { type: 'TAKE_LOAN', payload: { offerId: solOffers(state)[0].id } });
}

/** A hand-built two-hour loan so the final-hour snap is one tick away. */
function twoHourLoan(overrides: Partial<ActiveLoan> = {}): ActiveLoan {
  return {
    id: 'sol-loan-1-test',
    offerId: 'sol-loan-1',
    systemId: 'sol',
    principalCredits: 101,
    interestRate: 0.1,
    termHours: 2,
    totalInterestCredits: 10,
    totalOwedCredits: 111,
    remainingPrincipalCredits: 101,
    interestPaidCredits: 0,
    hoursBilled: 0,
    secondsSinceLastBill: 0,
    accruedSeconds: 0,
    pendingLoanCredits: 0,
    takenAtElapsedSeconds: 0,
    ...overrides,
  };
}

describe('deterministic port loan catalog', () => {
  it('quotes the same offers for the same seed and port, every time', () => {
    const state = base();
    expect(solOffers(state)).toEqual(solOffers(base()));
    expect(solOffers(state)).toHaveLength(3);
    for (const offer of solOffers(state)) {
      expect(offer.totalOwedCredits).toBe(offer.principalCredits + offer.totalInterestCredits);
      expect(offer.totalInterestCredits).toBe(
        Math.round(offer.principalCredits * offer.interestRate)
      );
    }
  });

  it('varies terms across ports so players can shop around', () => {
    const state = base();
    const portIds = Object.values(state.universeNodes)
      .filter((node) => node.hasSpaceport && node.id !== 'sol')
      .map((node) => node.id);
    expect(portIds.length).toBeGreaterThan(0);
    const catalogs = portIds.map((id) => JSON.stringify(getPortLoanOffers(state, id)));
    expect(new Set(catalogs).size).toBeGreaterThan(1);
  });

  it('quotes nothing away from a spaceport', () => {
    const state = base();
    const noPort = Object.values(state.universeNodes).find((node) => !node.hasSpaceport);
    expect(noPort).toBeDefined();
    expect(getPortLoanOffers(state, noPort?.id ?? '')).toEqual([]);
  });
});

describe('taking a loan', () => {
  it('pays out the principal, ledgers it, and does not count it as earned', () => {
    const state = base({ credits: 500 });
    const next = takeFirstLoan(state);
    const offer = solOffers(state)[0];
    const loan = next.activeLoans[0];
    expect(next.credits).toBe(500 + offer.principalCredits);
    expect(loan.principalCredits).toBe(offer.principalCredits);
    expect(loan.remainingPrincipalCredits).toBe(offer.principalCredits);
    expect(next.totalLoanBorrowedCredits).toBe(offer.principalCredits);
    expect(next.totalCreditsEarned).toBe(state.totalCreditsEarned);
    const entry = next.financialLedger.at(-1);
    expect(entry?.kind).toBe('LOAN_TAKEN');
    expect(entry?.deltaCredits).toBe(offer.principalCredits);
    expect(entry?.balanceAfter).toBe(500 + offer.principalCredits);
    expect(entry?.description).toContain(loan.id);
  });

  it('lets the same offer be taken repeatedly up to the hard cap, then refuses', () => {
    let state = base({ credits: 0 });
    for (let i = 0; i < MAX_ACTIVE_LOANS; i += 1) state = takeFirstLoan(state);
    expect(state.activeLoans).toHaveLength(MAX_ACTIVE_LOANS);
    expect(new Set(state.activeLoans.map((loan) => loan.id)).size).toBe(MAX_ACTIVE_LOANS);
    expect(takeFirstLoan(state)).toBe(state);
  });

  it('refuses loans outside a spaceport and unknown offers, by reference', () => {
    const hub = base({ gamePhase: 'STAR_SYSTEM_HUB' });
    expect(takeFirstLoan(hub)).toBe(hub);
    const bank = base();
    expect(gameReducer(bank, { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-99' } })).toBe(
      bank
    );
  });

  it('also originates from the spaceport welcome phase', () => {
    const welcome = base({ gamePhase: 'SPACEPORT_WELCOME' });
    expect(takeFirstLoan(welcome).activeLoans).toHaveLength(1);
  });
});

describe('per-minute accrual and hourly deduction', () => {
  it('accrues pending charges without deducting or ledgers before the hour', () => {
    const taken = takeFirstLoan(base({ credits: 1000 }));
    const after = tick(taken, 1800);
    expect(after.activeLoans[0].pendingLoanCredits).toBeGreaterThan(0);
    expect(after.activeLoans[0].accruedSeconds).toBe(1800);
    expect(after.financialLedger.filter((e) => e.kind === 'LOAN_HOURLY_PAYMENT')).toHaveLength(0);
    expect(after.credits).toBe(taken.credits);
  });

  it('deducts the scheduled payment on the 3600s boundary, after maintenance', () => {
    const taken = takeFirstLoan(base({ credits: 1000 }));
    const loan = taken.activeLoans[0];
    const expected =
      principalDueAfterCredits(loan, 1) +
      interestDueAfterCredits(loan, 1) -
      (loan.principalCredits - loan.remainingPrincipalCredits) -
      loan.interestPaidCredits;
    const billed = advanceFinancialClock(taken, 3600);
    expect(billed.loanPaidCredits).toBe(expected);
    expect(billed.state.credits).toBe(taken.credits - HOURLY_MAINTENANCE_COST_CR - expected);
    const kinds = billed.state.financialLedger.map((entry) => entry.kind);
    expect(kinds.indexOf('MAINTENANCE_BILL')).toBeLessThan(kinds.indexOf('LOAN_HOURLY_PAYMENT'));
    const entry = billed.state.financialLedger.find((e) => e.kind === 'LOAN_HOURLY_PAYMENT');
    expect(entry?.deltaCredits).toBe(-expected);
    expect(entry?.description).toContain(loan.id);
    expect(billed.state.activeLoans[0].hoursBilled).toBe(1);
    expect(billed.state.activeLoans[0].secondsSinceLastBill).toBe(0);
  });

  it('advances pending accrual through a partial minute', () => {
    const loan = twoHourLoan();
    const state = base({ activeLoans: [loan] });
    const after = tick(state, 30);
    expect(after.activeLoans[0].pendingLoanCredits).toBeGreaterThan(0);
    expect(accruedInterestCredits(after.activeLoans[0])).toBeCloseTo((10 * 30) / 7200, 10);
  });

  it('snaps the final hour to zero and auto-closes the loan without input', () => {
    const loan = twoHourLoan();
    const state = base({ credits: 1000, activeLoans: [loan] });
    const after = tick(state, 7200);
    expect(after.activeLoans).toHaveLength(0);
    const loanEntries = after.financialLedger.filter((e) => e.kind.startsWith('LOAN_'));
    const totalPaid = -loanEntries.reduce((sum, e) => sum + e.deltaCredits, 0);
    expect(totalPaid).toBe(loan.totalOwedCredits);
    expect(loanEntries.at(-1)?.kind).toBe('LOAN_PAID_OFF');
    expect(after.credits).toBe(1000 - 2 * HOURLY_MAINTENANCE_COST_CR - loan.totalOwedCredits);
  });

  it('bills a multi-hour catch-up hour by hour and agrees with split ticks', () => {
    const taken = takeFirstLoan(base({ credits: 5000 }));
    const whole = tick(taken, 7200);
    const split = tick(tick(taken, 3600), 3600);
    expect(whole.credits).toBe(split.credits);
    expect(whole.activeLoans[0].hoursBilled).toBe(2);
    expect(whole.financialLedger.map((e) => [e.kind, e.deltaCredits])).toEqual(
      split.financialLedger.map((e) => [e.kind, e.deltaCredits])
    );
  });
});

describe('early payoff', () => {
  it('charges remaining principal plus interest accrued to date, waiving the future', () => {
    const loan = twoHourLoan({ accruedSeconds: 3600, secondsSinceLastBill: 3600 });
    // One hour of a two-hour term: half the interest has accrued.
    expect(getLoanPayoffCredits(loan)).toBe(101 + 5);
    const state = base({ credits: 500, activeLoans: [loan] });
    const settled = gameReducer(state, {
      type: 'PAYOFF_LOAN',
      payload: { loanId: loan.id },
    });
    expect(settled.activeLoans).toHaveLength(0);
    expect(settled.credits).toBe(500 - 106);
    const entry = settled.financialLedger.at(-1);
    expect(entry?.kind).toBe('LOAN_PAID_OFF');
    expect(entry?.description).toContain('early');
    expect(entry?.deltaCredits).toBe(-106);
  });

  it('includes the partial minute since the last bill in the payoff', () => {
    const atHour = twoHourLoan({ accruedSeconds: 3600, secondsSinceLastBill: 3600 });
    const pastHour = twoHourLoan({ accruedSeconds: 3630, secondsSinceLastBill: 3630 });
    expect(getLoanPayoffCredits(pastHour)).toBeGreaterThan(getLoanPayoffCredits(atHour));
  });

  it('refuses payoff when credits cannot cover it or would breach the limit', () => {
    const loan = twoHourLoan();
    const poor = base({ credits: 50, activeLoans: [loan] });
    expect(gameReducer(poor, { type: 'PAYOFF_LOAN', payload: { loanId: loan.id } })).toBe(poor);
    const strained = base({
      credits: 500,
      bankruptcyCreditLimit: 600,
      activeLoans: [loan],
    });
    expect(gameReducer(strained, { type: 'PAYOFF_LOAN', payload: { loanId: loan.id } })).toBe(
      strained
    );
  });

  it('pays loans off in any order', () => {
    const first = takeFirstLoan(base({ credits: 5000 }));
    const second = takeFirstLoan({ ...first });
    const target = second.activeLoans[1];
    const settled = gameReducer(second, {
      type: 'PAYOFF_LOAN',
      payload: { loanId: target.id },
    });
    expect(settled.activeLoans.map((loan) => loan.id)).toEqual([second.activeLoans[0].id]);
  });
});

describe('hourly ordering and bankruptcy', () => {
  it('runs maintenance, then loans, then bankruptcy — and stops the run there', () => {
    const loan = twoHourLoan({
      principalCredits: 240,
      totalInterestCredits: 24,
      totalOwedCredits: 264,
      remainingPrincipalCredits: 240,
      termHours: 24,
    });
    // Hour one: -5 maintenance then -11 loan payment lands at -101, past the -100 limit.
    const state = base({ credits: -85, activeLoans: [loan] });
    const billed = advanceFinancialClock(state, 7200);
    expect(billed.state.gamePhase).toBe('END_GAME');
    expect(billed.state.endGameOutcome?.outcome).toBe('BANKRUPTCY');
    const kinds = billed.state.financialLedger.map((entry) => entry.kind);
    expect(kinds).toEqual(['MAINTENANCE_BILL', 'LOAN_HOURLY_PAYMENT']);
    expect(billed.loanPaidCredits).toBe(11);
  });

  it('leaves active loans untouched by a pirate raid toll', () => {
    const taken = takeFirstLoan(base({ credits: 500, cargo: { Fe: 4 } }));
    const raided = gameReducer(
      { ...taken, gamePhase: 'PIRATE_LOSS' as const },
      { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} }
    );
    expect(raided.activeLoans).toBe(taken.activeLoans);
  });
});

describe('net worth on static average prices', () => {
  it('values cargo at the mean port midpoint and falls back for unquoted symbols', () => {
    const state = base({ credits: 100, cargo: { Fe: 2 } });
    const average = getStaticAverageElementPrice(state, 'Fe');
    expect(average).toBeGreaterThan(0);
    expect(cargoValueAtStaticAverages(state)).toBe(average * 2);
    expect(getStaticAverageElementPrice(state, 'Xx')).toBe(FALLBACK_STATIC_AVERAGE_CREDITS);
    expect(getNetWorth(state)).toBeCloseTo(100 + average * 2, 5);
  });

  it('subtracts every credit of loan debt and counts negative credits against', () => {
    const taken = takeFirstLoan(base({ credits: 100, cargo: {} }));
    const loan = taken.activeLoans[0];
    expect(totalOwedDebtCredits(taken)).toBeCloseTo(remainingOwedCredits(loan), 10);
    expect(getNetWorth(taken)).toBeCloseTo(taken.credits - remainingOwedCredits(loan), 5);
    expect(getNetWorth({ ...taken, credits: -50 })).toBeLessThan(getNetWorth(taken));
  });
});

describe('offline progression and persistence', () => {
  it('reports offline loan payments in the summary', () => {
    const taken = takeFirstLoan(base({ credits: 1000 }));
    const resolution = resolveOfflineProgression(taken, 1000 + 7200_000, 1000);
    expect(resolution.summary.loanPaidCredits).toBeGreaterThan(0);
    expect(resolution.state.financialLedger.some((e) => e.kind === 'LOAN_HOURLY_PAYMENT')).toBe(
      true
    );
  });

  it('hydrates older saves without loan fields to safe defaults', () => {
    const taken = takeFirstLoan(base());
    const legacyState = {
      ...taken,
      activeLoans: undefined,
      totalLoanBorrowedCredits: undefined,
    };
    const restored = importSave(
      JSON.stringify({ schema: 'space_idle_save_v1', state: legacyState, lastTimestampMs: 0 })
    );
    expect(restored?.state.activeLoans).toEqual([]);
    expect(restored?.state.totalLoanBorrowedCredits).toBe(0);
  });

  it('round-trips active loans through an exported save', () => {
    const taken = takeFirstLoan(base());
    const restored = importSave(exportSave(taken));
    expect(restored?.state.activeLoans).toEqual(taken.activeLoans);
    expect(restored?.state.totalLoanBorrowedCredits).toBe(taken.totalLoanBorrowedCredits);
  });
});

describe('immutability', () => {
  it('never mutates a frozen state while accruing, billing or paying off', () => {
    const taken = takeFirstLoan(base({ credits: 5000 }));
    const frozen = deepFreeze(taken);
    const afterHour = tick(frozen, 3600);
    expect(afterHour.activeLoans[0].hoursBilled).toBe(1);
    expect(frozen.activeLoans[0].hoursBilled).toBe(0);
    expect(frozen.credits).toBe(taken.credits);
    const settled = gameReducer(frozen, {
      type: 'PAYOFF_LOAN',
      payload: { loanId: taken.activeLoans[0].id },
    });
    expect(settled.activeLoans).toHaveLength(0);
    expect(frozen.activeLoans).toHaveLength(1);
  });
});
