import { getBalanceSheet } from '@/engine/balanceSheet';
import { bodyNameOf, colonyPayoutCreditsPerHour } from '@/engine/colony';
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
    colonies: state.colonies.map((colony) => ({
      bodyId: colony.bodyId,
      bodyName: bodyNameOf(state, colony.bodyId),
      profitSharePct: colony.profitSharePct,
      hourlyPayoutCr: colonyPayoutCreditsPerHour(colony, state),
      totalProfitCr: colony.totalProfitCr,
    })),
  };
}
