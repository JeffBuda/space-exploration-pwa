/**
 * The unified hourly settlement: every recurring hourly credit movement in one
 * deterministic pass.
 *
 * Called by live `TICK`, by `TIME_SKIP_CLICK` and by `resolveOfflineProgression` —
 * an hour costs the same credits no matter how time advances. Pure and
 * copy-on-write: no React, DOM, `Date`, `Math.random` or in-place mutation.
 *
 * Settlement order on every completed 3,600s boundary:
 *  1. Colony profit-share income (credited first, so it can avert bankruptcy)
 *  2. Ship maintenance
 *  3. Loan amortization (final bill closes the loan)
 *  4. Financial risk alerts, then bankruptcy
 *
 * `hourlyRemainderSeconds` always stays below one hour after settlement, so
 * sub-hour play, StarBot skips and offline stays never double-charge or drop
 * fractional hours.
 */
import { lookup } from '@/lib/records';
import {
  applyCreditDelta,
  checkBankruptcy,
  evaluateFinancialAlerts,
  pendingMaintenanceFor,
} from './financials';
import { ageLoans, billDueLoans } from './loans';
import { bodyNameOf, bodySystemId, colonyPayoutCreditsPerHour, creditColonyProfit } from './colony';
import { HOURLY_MAINTENANCE_COST_CR, SECONDS_PER_HOUR } from './constants';
import type { FinancialLedgerEntry, GameState } from './gameStateMachine.types';

export interface HourlySettlementSummary {
  readonly hoursSettled: number;
  readonly colonyIncomeCr: number;
  readonly maintenanceExpenseCr: number;
  readonly loanPaymentCr: number;
  readonly loansClosedCount: number;
  readonly ledgerEntries: readonly FinancialLedgerEntry[];
}

const ZERO_SUMMARY: HourlySettlementSummary = {
  hoursSettled: 0,
  colonyIncomeCr: 0,
  maintenanceExpenseCr: 0,
  loanPaymentCr: 0,
  loansClosedCount: 0,
  ledgerEntries: [],
};

interface BillAccumulator {
  readonly state: GameState;
  readonly loanPaymentCr: number;
  readonly loansClosedCount: number;
  readonly colonyIncomeCr: number;
  readonly maintenanceExpenseCr: number;
  readonly agedSeconds: number;
}

function systemName(state: GameState): string {
  return lookup(state.universeNodes, state.currentLocationId)?.name ?? state.currentLocationId;
}

function loansClosedSince(stateBefore: GameState, stateAfter: GameState): number {
  return stateAfter.financialLedger
    .slice(stateBefore.financialLedger.length)
    .filter((entry) => entry.kind === 'LOAN_PAID_OFF').length;
}

/** Bill every due hour, one at a time, stopping at once on bankruptcy. */
function billHour(
  current: GameState,
  billBase: number,
  hour: number,
  hoursBilled: number,
  firstBillAfter: number,
  acc: BillAccumulator
): {
  readonly state: GameState;
  readonly loanPaymentCr: number;
  readonly loansClosedCount: number;
  readonly colonyIncomeCr: number;
  readonly maintenanceExpenseCr: number;
  readonly agedSeconds: number;
  readonly hoursBilled: number;
} {
  if (hour >= hoursBilled) {
    return {
      state: current,
      loanPaymentCr: acc.loanPaymentCr,
      loansClosedCount: acc.loansClosedCount,
      colonyIncomeCr: acc.colonyIncomeCr,
      maintenanceExpenseCr: acc.maintenanceExpenseCr,
      agedSeconds: acc.agedSeconds,
      hoursBilled: hour,
    };
  }
  const segmentSeconds = hour === 0 ? Math.max(0, firstBillAfter) : SECONDS_PER_HOUR;
  // The moment this boundary is crossed, on the clock of the advance that started it.
  const billAtElapsedSeconds = billBase + firstBillAfter + hour * SECONDS_PER_HOUR;
  const aged = ageLoans(current, segmentSeconds);

  // 1. Colony profit-share income first: earned income can avert bankruptcy.
  const payouts = aged.colonies
    .map((colony) => ({ colony, payout: colonyPayoutCreditsPerHour(colony, aged) }))
    .filter(({ payout }) => payout > 0);
  const paidOut = payouts.reduce(
    (current, { colony, payout }) =>
      applyCreditDelta(current, {
        kind: 'COLONY_PAYOUT',
        deltaCredits: payout,
        description: `Profit share from ${bodyNameOf(aged, colony.bodyId)} colony (+${payout} CR)`,
        systemId: bodySystemId(aged, colony.bodyId),
        timestampElapsedSeconds: billAtElapsedSeconds,
      }),
    aged
  );
  const withIncome = creditColonyProfit(paidOut, payouts);
  const incomeThisHour = payouts.reduce((sum, { payout }) => sum + payout, 0);

  // 2. Ship maintenance.
  const maintained = applyCreditDelta(withIncome, {
    kind: 'MAINTENANCE_BILL',
    deltaCredits: -HOURLY_MAINTENANCE_COST_CR,
    description: `Hourly maintenance at ${systemName(aged)} (-${HOURLY_MAINTENANCE_COST_CR} CR)`,
    timestampElapsedSeconds: billAtElapsedSeconds,
  });

  // 3. Loan amortization; the final scheduled bill closes the loan.
  const loansBilled = billDueLoans(applyCreditDelta, maintained, billAtElapsedSeconds);
  const paidThisHour = loansBilled.loanPaidCredits;
  const closedThisHour = loansClosedSince(maintained, loansBilled.state);

  // 4. Risk alerts, then bankruptcy.
  const afterAlerts = evaluateFinancialAlerts(loansBilled.state, billAtElapsedSeconds);
  const afterBankruptcy = checkBankruptcy(afterAlerts);
  if (afterBankruptcy.gamePhase === 'END_GAME') {
    return {
      state: afterBankruptcy,
      loanPaymentCr: acc.loanPaymentCr + paidThisHour,
      loansClosedCount: acc.loansClosedCount + closedThisHour,
      colonyIncomeCr: acc.colonyIncomeCr + incomeThisHour,
      maintenanceExpenseCr: acc.maintenanceExpenseCr + HOURLY_MAINTENANCE_COST_CR,
      agedSeconds: acc.agedSeconds + segmentSeconds,
      hoursBilled: hour + 1,
    };
  }
  return billHour(afterBankruptcy, billBase, hour + 1, hoursBilled, firstBillAfter, {
    state: afterBankruptcy,
    loanPaymentCr: acc.loanPaymentCr + paidThisHour,
    loansClosedCount: acc.loansClosedCount + closedThisHour,
    colonyIncomeCr: acc.colonyIncomeCr + incomeThisHour,
    maintenanceExpenseCr: acc.maintenanceExpenseCr + HOURLY_MAINTENANCE_COST_CR,
    agedSeconds: acc.agedSeconds + segmentSeconds,
  });
}

/**
 * Advance the hourly economy by `deltaSeconds`. Every crossed 3,600s boundary
 * settles income and expenses in the fixed order above; the remainder carries
 * forward, always below one hour.
 */
export function advanceHourlyEconomy(
  state: GameState,
  deltaSeconds: number
): { readonly state: GameState; readonly summary: HourlySettlementSummary } {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0 || state.gamePhase === 'END_GAME') {
    return { state, summary: ZERO_SUMMARY };
  }
  const startRemainder = state.hourlyRemainderSeconds;
  const rawTotal = startRemainder + deltaSeconds;
  // Snap float residue at minute boundaries so a split tick bills exactly like one whole tick.
  const nearestMinute = Math.round(rawTotal / 60) * 60;
  const total = Math.abs(rawTotal - nearestMinute) <= 1e-6 ? nearestMinute : rawTotal;
  const hoursBilled = Math.floor(total / SECONDS_PER_HOUR);
  const remainderSeconds = total - hoursBilled * SECONDS_PER_HOUR;
  const firstBillAfter = SECONDS_PER_HOUR - startRemainder;
  const initial: GameState = {
    ...state,
    hourlyRemainderSeconds: remainderSeconds,
    pendingMaintenanceCredits: pendingMaintenanceFor(remainderSeconds),
  };
  const beforeLedgerLen = state.financialLedger.length;

  const run =
    hoursBilled === 0
      ? {
          // No full hour crossed: age loans once for the whole stretch, bill nothing.
          state: evaluateFinancialAlerts(ageLoans(initial, deltaSeconds)),
          loanPaymentCr: 0,
          loansClosedCount: 0,
          colonyIncomeCr: 0,
          maintenanceExpenseCr: 0,
          agedSeconds: deltaSeconds,
          hoursBilled: 0,
        }
      : billHour(initial, state.elapsedSeconds, 0, hoursBilled, firstBillAfter, {
          state: initial,
          loanPaymentCr: 0,
          loansClosedCount: 0,
          colonyIncomeCr: 0,
          maintenanceExpenseCr: 0,
          agedSeconds: 0,
        });
  const next =
    run.state.gamePhase !== 'END_GAME'
      ? ageLoans(run.state, Math.max(0, deltaSeconds - run.agedSeconds))
      : run.state;
  const summary: HourlySettlementSummary = {
    hoursSettled: run.hoursBilled,
    colonyIncomeCr: run.colonyIncomeCr,
    maintenanceExpenseCr: run.maintenanceExpenseCr,
    loanPaymentCr: run.loanPaymentCr,
    loansClosedCount: run.loansClosedCount,
    ledgerEntries: next.financialLedger.slice(beforeLedgerLen),
  };
  return { state: next, summary };
}
