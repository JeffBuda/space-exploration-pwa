import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { deepFreeze } from '@/test/deepFreeze';
import { getBalanceSheet, getNetWorth } from './balanceSheet';
import { createInitialGameState } from './gameStateMachine';
import type { GameState } from './gameStateMachine.types';
import { cargoValueAtStaticAverages, getLoanPayoffCredits } from './loans';

function atBank(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState('balance-sheet-seed'),
    gamePhase: 'SPACEPORT_BANK',
    credits: 500,
    ...overrides,
  };
}

const borrow = (state: GameState, offerId = 'sol-loan-1'): GameState =>
  gameReducer(state, { type: 'TAKE_LOAN', payload: { offerId } });

describe('balance sheet', () => {
  it('lists cash and cargo as assets with whole-credit lines that add up', () => {
    const state = atBank({ credits: 120, cargo: { Fe: 3 } });
    const sheet = getBalanceSheet(state);
    expect(sheet.assets.map((line) => line.label)).toEqual([
      'Credits on hand',
      'Cargo at average prices',
    ]);
    expect(sheet.assets[0].credits).toBe(120);
    expect(sheet.assets[1].credits).toBe(Math.round(cargoValueAtStaticAverages(state)));
    expect(sheet.totalAssetsCredits).toBe(sheet.assets[0].credits + sheet.assets[1].credits);
    expect(sheet.totalLiabilitiesCredits).toBe(0);
    expect(sheet.netWorthCredits).toBe(sheet.totalAssetsCredits);
  });

  it('counts each loan at its payoff today and nets it against assets', () => {
    const taken = borrow(borrow(atBank({ credits: 0 })), 'sol-loan-2');
    const debt = taken.activeLoans.reduce((sum, loan) => sum + getLoanPayoffCredits(loan), 0);
    const sheet = getBalanceSheet(taken);
    expect(sheet.liabilities[0]).toEqual({ label: 'Bank loans (payoff today)', credits: debt });
    expect(sheet.netWorthCredits).toBe(taken.credits - debt);
    expect(getNetWorth(taken)).toBe(sheet.netWorthCredits);
  });

  it('treats a negative balance as an overdraft liability, never as a negative asset', () => {
    const sheet = getBalanceSheet(atBank({ credits: -40 }));
    expect(sheet.assets[0].credits).toBe(0);
    expect(sheet.liabilities[1]).toEqual({ label: 'Overdraft', credits: 40 });
    expect(sheet.netWorthCredits).toBe(-40);
  });

  it('is always whole credits and never mutates a frozen state', () => {
    const taken = deepFreeze(borrow(atBank({ credits: 77, cargo: { Fe: 1, Au: 2 } })));
    const sheet = getBalanceSheet(taken);
    for (const value of [
      ...sheet.assets.map((line) => line.credits),
      ...sheet.liabilities.map((line) => line.credits),
      sheet.netWorthCredits,
    ]) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});
