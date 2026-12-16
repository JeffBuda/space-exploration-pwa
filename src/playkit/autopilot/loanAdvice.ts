import { HOURLY_MAINTENANCE_COST_CR, MAX_ACTIVE_LOANS } from '@/engine/constants';
import { nextHourBillsCredits } from '@/engine/financials';
import type { GameState } from '@/engine/gameStateMachine.types';
import { LOAN_ORIGINATION_PHASES } from '@/engine/loans';

/** Hint and Oracle share this: borrow when cash is thin, but never add a loan whose payments cash already cannot meet. */
export function shouldBorrow(state: GameState): boolean {
  if (!LOAN_ORIGINATION_PHASES.has(state.gamePhase)) return false;
  if (state.activeLoans.length >= MAX_ACTIVE_LOANS) return false;
  if (state.credits >= HOURLY_MAINTENANCE_COST_CR * 2) return false;
  return state.activeLoans.length === 0 || state.credits >= nextHourBillsCredits(state);
}
