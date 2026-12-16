/** Saved bank loans: duplicate ids heal on import, and fields the billing math divides by are checked. */
import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { ActiveLoan, GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { importSave } from './persistence';

function borrowed(): GameState {
  const bank: GameState = {
    ...createInitialGameState('save-loans-seed'),
    gamePhase: 'SPACEPORT_BANK',
    credits: 500,
  };
  return gameReducer(bank, { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-1' } });
}

function restore(state: unknown) {
  return importSave(JSON.stringify({ schema: 'space_idle_save_v1', state, lastTimestampMs: 0 }));
}

const withLoan = (state: GameState, patch: Partial<ActiveLoan>): GameState => ({
  ...state,
  activeLoans: [{ ...state.activeLoans[0], ...patch }],
});

describe('saved loans', () => {
  it('gives a repeated loan id a suffix so each loan is addressable', () => {
    const state = borrowed();
    const twin = { ...state.activeLoans[0] };
    const restored = restore({ ...state, activeLoans: [twin, twin, twin] });
    const ids = restored?.state.activeLoans.map((loan) => loan.id) ?? [];
    expect(ids).toEqual([twin.id, `${twin.id}-2`, `${twin.id}-3`]);
  });

  it('keeps a valid loan list untouched', () => {
    const state = borrowed();
    expect(restore(state)?.state.activeLoans).toEqual(state.activeLoans);
  });

  it('does not enforce the loan cap on load, so rebalancing cannot brick a save', () => {
    const state = borrowed();
    const many = Array.from({ length: 8 }, (_, i) => ({
      ...state.activeLoans[0],
      id: `loan-${String(i)}`,
    }));
    expect(restore({ ...state, activeLoans: many })?.state.activeLoans).toHaveLength(8);
  });

  it.each([
    ['a zero term', { termHours: 0 }],
    ['a fractional term', { termHours: 2.5 }],
    ['a negative principal', { principalCredits: -5 }],
    ['negative interest owed', { totalInterestCredits: -1 }],
    ['hours billed past the term', { hoursBilled: 100_000 }],
    ['more principal left than was lent', { remainingPrincipalCredits: 1_000_000 }],
    ['more interest paid than charged', { interestPaidCredits: 1_000_000 }],
    ['a negative accrual clock', { accruedSeconds: -1 }],
  ])('rejects a save with %s', (_label, patch) => {
    expect(restore(withLoan(borrowed(), patch))).toBeNull();
  });

  it('rejects a negative lifetime borrowed total', () => {
    expect(restore({ ...borrowed(), totalLoanBorrowedCredits: -1 })).toBeNull();
  });
});
