import { getBalanceSheet } from '@/engine/balanceSheet';
import { nextHourBillsCredits, runwayHours } from '@/engine/financials';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { FinancialsView } from '@/lib/financialsView';

/** The balance sheet and the hourly cash outlook, computed on demand from the state. */
export function buildFinancialsView(state: GameState): FinancialsView {
  const sheet = getBalanceSheet(state);
  return {
    assets: sheet.assets,
    liabilities: sheet.liabilities,
    totalAssetsCredits: sheet.totalAssetsCredits,
    totalLiabilitiesCredits: sheet.totalLiabilitiesCredits,
    netWorthCredits: sheet.netWorthCredits,
    nextHourBillsCredits: nextHourBillsCredits(state),
    runwayHours: runwayHours(state),
  };
}
