/**
 * Moving the fleet and the hourly economy together. Freighter payouts and the hourly maintenance bill
 * both write the credit ledger, so the order they happen in decides every `balanceAfter`. Splitting
 * the span at each hourly bill (freighters first, then the bill) makes that order the same however
 * the time is chunked: one `TICK`, many, a time skip or an offline catch-up all give identical state.
 */
import { SECONDS_PER_HOUR } from './constants';
import type { GameState } from './gameStateMachine.types';
import { HACK_BOT_CATCH_UP_CAP_SECONDS } from './hackBotConstants';
import { fleetCanRun, reanchorHackBots, stepHackBotWindow } from './hackBotStepper';
import type { HackBotTurnEvaluator } from './hackBotTurn.types';
import { advanceHourlyEconomy, type HourlySettlementSummary } from './hourlyEconomy';

export interface FleetEconomyResult {
  readonly state: GameState;
  readonly summary: HourlySettlementSummary;
}

const TIME_EPSILON = 1e-9;
/** An hour per bill and a day of window: far above what a span can need, so the loop always ends. */
const MAX_SEGMENTS = 64;

const NO_SUMMARY: HourlySettlementSummary = {
  hoursSettled: 0,
  colonyIncomeCr: 0,
  maintenanceExpenseCr: 0,
  loanPaymentCr: 0,
  loansClosedCount: 0,
  ledgerEntries: [],
};

function mergeSummaries(
  a: HourlySettlementSummary,
  b: HourlySettlementSummary
): HourlySettlementSummary {
  return {
    hoursSettled: a.hoursSettled + b.hoursSettled,
    colonyIncomeCr: a.colonyIncomeCr + b.colonyIncomeCr,
    maintenanceExpenseCr: a.maintenanceExpenseCr + b.maintenanceExpenseCr,
    loanPaymentCr: a.loanPaymentCr + b.loanPaymentCr,
    loansClosedCount: a.loansClosedCount + b.loansClosedCount,
    ledgerEntries: [...a.ledgerEntries, ...b.ledgerEntries],
  };
}

/** The same economy step with the clock moved on by `seconds`, because a later segment starts there. */
function settleSegment(
  acc: FleetEconomyResult,
  evaluate: HackBotTurnEvaluator,
  seconds: number
): FleetEconomyResult {
  const settled = advanceHourlyEconomy(stepHackBotWindow(acc.state, evaluate, seconds), seconds);
  return {
    state: { ...settled.state, elapsedSeconds: acc.state.elapsedSeconds + seconds },
    summary: mergeSummaries(acc.summary, settled.summary),
  };
}

function runSegments(
  acc: FleetEconomyResult,
  evaluate: HackBotTurnEvaluator,
  remaining: number,
  segmentsLeft: number
): FleetEconomyResult {
  if (remaining <= TIME_EPSILON || segmentsLeft === 0) return acc;
  const untilBill = SECONDS_PER_HOUR - acc.state.hourlyRemainderSeconds;
  const step = remaining <= untilBill + TIME_EPSILON ? remaining : untilBill;
  return runSegments(
    settleSegment(acc, evaluate, step),
    evaluate,
    remaining - step,
    segmentsLeft - 1
  );
}

/**
 * Advances the freighters and the hourly economy by `seconds`, as `advanceHourlyEconomy` alone does
 * when there is no fleet to run. The returned state keeps the caller's `elapsedSeconds`; the caller
 * advances the clock afterwards, as it always has.
 */
export function advanceFleetAndEconomy(
  state: GameState,
  evaluate: HackBotTurnEvaluator | undefined,
  seconds: number
): FleetEconomyResult {
  if (!fleetCanRun(state, evaluate) || !Number.isFinite(seconds) || seconds <= 0) {
    return advanceHourlyEconomy(state, seconds);
  }
  const skipped = Math.max(0, seconds - HACK_BOT_CATCH_UP_CAP_SECONDS);
  const start: FleetEconomyResult = { state, summary: NO_SUMMARY };
  const head = skipped > 0 ? settleSkipped(start, skipped) : start;
  const done = runSegments(head, evaluate, seconds - skipped, MAX_SEGMENTS);
  return { ...done, state: { ...done.state, elapsedSeconds: state.elapsedSeconds } };
}

/** The time before the last 24 hours: the economy runs on, and the fleet goes home. */
function settleSkipped(acc: FleetEconomyResult, skipped: number): FleetEconomyResult {
  const resumeAt = acc.state.elapsedSeconds + skipped;
  const settled = advanceHourlyEconomy(reanchorHackBots(acc.state, resumeAt), skipped);
  return {
    state: { ...settled.state, elapsedSeconds: resumeAt },
    summary: mergeSummaries(acc.summary, settled.summary),
  };
}
