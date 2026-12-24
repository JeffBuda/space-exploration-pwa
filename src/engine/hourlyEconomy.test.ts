import { describe, expect, it } from 'vitest';
import { deepFreeze } from '@/test/deepFreeze';
import { createInitialGameState } from './gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { advanceHourlyEconomy } from './hourlyEconomy';
import {
  COLONY_CONSTANTS,
  HOURLY_MAINTENANCE_COST_CR,
  MAINTENANCE_INTERVAL_SECONDS,
} from './constants';
import { colonyPayoutCreditsPerHour, staticBaselineElementPrice } from './colony';
import type { GameState } from './gameStateMachine.types';

/** Orbiting a scanned Safe Sol body with minables, finished colony at 10% profit share. */
function withColony(seed: string): { state: GameState; bodyId: string } {
  const initial = createInitialGameState(seed);
  const bodies = initial.universeBodies.sol;
  const body = bodies.find((b) => b.safety === 'Safe' && b.minableElements.length > 0);
  if (!body) throw new Error('fixture lacks a safe minable body');
  const bodyId = body.id;
  let state: GameState = deepFreeze({
    ...initial,
    gamePhase: 'ORBITING_BODY',
    selectedBodyId: bodyId,
    scannedBodyIds: [bodyId],
    credits: 10_000,
  });
  state = gameReducer(state, { type: 'ESTABLISH_COLONY', payload: { bodyId } });
  state = gameReducer(state, {
    type: 'TICK',
    payload: { deltaMs: 600_000, deltaSeconds: COLONY_CONSTANTS.FIRST_TIER_BUILD_SECONDS },
  });
  state = gameReducer(state, { type: 'FINISH_COLONY', payload: { bodyId } });
  return { state, bodyId };
}

describe('hourly settlement grid', () => {
  it('bills nothing and carries the remainder for sub-hour play', () => {
    const state = createInitialGameState('grid-seed');
    const result = advanceHourlyEconomy(state, 1800);
    expect(result.summary.hoursSettled).toBe(0);
    expect(result.summary.ledgerEntries).toEqual([]);
    expect(result.state.hourlyRemainderSeconds).toBe(1800);
    expect(result.state.credits).toBe(state.credits);
  });

  it('bills exactly one hour at the 3600s boundary', () => {
    const state = createInitialGameState('grid-seed');
    const result = advanceHourlyEconomy(state, MAINTENANCE_INTERVAL_SECONDS);
    expect(result.summary.hoursSettled).toBe(1);
    expect(result.summary.maintenanceExpenseCr).toBe(HOURLY_MAINTENANCE_COST_CR);
    expect(result.state.credits).toBe(state.credits - HOURLY_MAINTENANCE_COST_CR);
    expect(result.state.hourlyRemainderSeconds).toBe(0);
    expect(result.state.pendingMaintenanceCredits).toBe(0);
    const entry = result.state.financialLedger.at(-1);
    expect(entry?.kind).toBe('MAINTENANCE_BILL');
    expect(entry?.deltaCredits).toBe(-HOURLY_MAINTENANCE_COST_CR);
  });

  it('bills every due hour and keeps the remainder below one hour', () => {
    const state = createInitialGameState('grid-seed');
    const result = advanceHourlyEconomy(state, 3 * MAINTENANCE_INTERVAL_SECONDS + 750);
    expect(result.summary.hoursSettled).toBe(3);
    expect(result.state.hourlyRemainderSeconds).toBe(750);
    expect(result.state.credits).toBe(state.credits - 3 * HOURLY_MAINTENANCE_COST_CR);
    expect(result.state.financialLedger.filter((e) => e.kind === 'MAINTENANCE_BILL')).toHaveLength(
      3
    );
  });

  it('never settles while the run is already over', () => {
    const state: GameState = { ...createInitialGameState('grid-seed'), gamePhase: 'END_GAME' };
    const result = advanceHourlyEconomy(state, 7200);
    expect(result.summary.hoursSettled).toBe(0);
    expect(result.state).toBe(state);
  });
});

describe('colony profit-share income', () => {
  it('adds every settled payout to the running profit total of the colony', () => {
    const { state, bodyId } = withColony('colony-total-seed');
    const payout = colonyPayoutCreditsPerHour(state.colonies[0], state);
    const result = advanceHourlyEconomy(state, MAINTENANCE_INTERVAL_SECONDS * 2);
    expect(result.state.colonies.find((colony) => colony.bodyId === bodyId)?.totalProfitCr).toBe(
      payout * 2
    );
  });

  it('credits every active colony once per settled hour', () => {
    const { state } = withColony('colony-income-seed');
    const colony = state.colonies[0];
    const expected = colonyPayoutCreditsPerHour(colony, state);
    const result = advanceHourlyEconomy(state, MAINTENANCE_INTERVAL_SECONDS);
    expect(result.summary.colonyIncomeCr).toBe(expected);
    expect(result.state.credits).toBe(state.credits + expected - HOURLY_MAINTENANCE_COST_CR);
    if (expected > 0) {
      const entry = result.summary.ledgerEntries.find((e) => e.kind === 'COLONY_PAYOUT');
      expect(entry).toBeDefined();
      expect(entry?.deltaCredits).toBe(expected);
      expect(entry?.balanceAfter).toBe(state.credits + expected);
    }
  });

  it('credits income before deducting maintenance, so a colony can avert bankruptcy', () => {
    const { state } = withColony('colony-income-seed');
    const colony = state.colonies[0];
    const payout = colonyPayoutCreditsPerHour(colony, state);
    // Maintenance alone would breach the limit; the colony payout is credited first.
    const broke = { ...state, credits: 0, bankruptcyCreditLimit: -4 };
    const result = advanceHourlyEconomy(broke, MAINTENANCE_INTERVAL_SECONDS);
    if (payout >= 1) {
      expect(result.state.gamePhase).not.toBe('END_GAME');
      expect(result.state.credits).toBe(broke.credits + payout - HOURLY_MAINTENANCE_COST_CR);
    } else {
      expect(result.state.gamePhase).toBe('END_GAME');
    }
    const kinds = result.summary.ledgerEntries.map((e) => e.kind);
    const payIndex = kinds.indexOf('COLONY_PAYOUT');
    const billIndex = kinds.indexOf('MAINTENANCE_BILL');
    if (payIndex >= 0 && billIndex >= 0) expect(payIndex).toBeLessThan(billIndex);
  });

  it('payouts are whole credits derived from the static baseline price', () => {
    const { state } = withColony('colony-price-seed');
    const colony = state.colonies[0];
    const price = staticBaselineElementPrice(state);
    expect(price).toBeGreaterThan(0);
    expect(colonyPayoutCreditsPerHour(colony, state)).toBe(
      Math.floor(
        COLONY_CONSTANTS.PAYOUT_ELEMENT_UNITS_PER_HOUR * price * (colony.profitSharePct / 100)
      )
    );
  });
});

describe('loans and bankruptcy in the settlement', () => {
  it('settles the maintenance bill then the loan installment each hour', () => {
    const state = withColony('colony-loan-seed').state;
    const indebted = {
      ...state,
      credits: 10_000,
      activeLoans: [
        {
          id: 'sol-loan-1',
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
          secondsSinceLastBill: MAINTENANCE_INTERVAL_SECONDS,
          accruedSeconds: 0,
          pendingLoanCredits: 11,
          takenAtElapsedSeconds: 0,
        },
      ],
    };
    const result = advanceHourlyEconomy(deepFreeze(indebted), MAINTENANCE_INTERVAL_SECONDS);
    expect(result.summary.loanPaymentCr).toBeGreaterThan(0);
    const kinds = result.summary.ledgerEntries.map((e) => e.kind);
    expect(kinds).toContain('MAINTENANCE_BILL');
    expect(kinds).toContain('LOAN_HOURLY_PAYMENT');
    // Income is always settled before deductions.
    const payIndex = kinds.indexOf('COLONY_PAYOUT');
    const billIndex = kinds.indexOf('MAINTENANCE_BILL');
    const loanIndex = kinds.indexOf('LOAN_HOURLY_PAYMENT');
    if (payIndex >= 0) expect(payIndex).toBeLessThan(billIndex);
    expect(billIndex).toBeLessThan(loanIndex);
  });

  it('halts at bankruptcy and reports the hours actually settled', () => {
    const state = {
      ...createInitialGameState('bankrupt-seed'),
      credits: 0,
      bankruptcyCreditLimit: -1,
    };
    const result = advanceHourlyEconomy(state, 10 * MAINTENANCE_INTERVAL_SECONDS);
    expect(result.state.gamePhase).toBe('END_GAME');
    expect(result.state.endGameOutcome?.outcome).toBe('BANKRUPTCY');
    expect(result.summary.hoursSettled).toBe(1);
    expect(result.summary.ledgerEntries.some((e) => e.kind === 'MAINTENANCE_BILL')).toBe(true);
  });
});
