/**
 * Read-only finance reports for the Ship Co-Pilot (`expenses`, `income`,
 * `finances`): the unified financial ledger plus the live maintenance bill.
 * Pure reads of engine state — nothing here dispatches.
 */
import { HOURLY_MAINTENANCE_COST_CR } from '@/engine/constants';
import { runwayHours, secondsUntilNextBill } from '@/engine/financials';
import type { FinancialLedgerEntry, GameState } from '@/engine/gameStateMachine.types';
import { formatCredits } from '@/lib/game';
import { formatWholeNumber } from './formatNumber';
import { readOnlyPlan } from './copilotPlanSupport';
import type { CopilotPlan, FinanceCommand } from './copilotTypes';

const RECENT_LIMIT = 5;

function signed(amount: number): string {
  return amount > 0 ? `+${formatCredits(amount)}` : formatCredits(amount);
}

function ledgerLine(entry: FinancialLedgerEntry): string {
  return `${signed(entry.deltaCredits)} CR · ${entry.kind} · ${entry.description} · balance ${formatCredits(entry.balanceAfter)} CR`;
}

function recentEntries(state: GameState, predicate: (entry: FinancialLedgerEntry) => boolean) {
  return state.financialLedger.filter(predicate).slice(-RECENT_LIMIT).reverse();
}

function billLine(state: GameState): string {
  const pending = state.pendingMaintenanceCredits;
  const pendingText = `${formatWholeNumber(pending)} CR`;
  return `Maintenance ${HOURLY_MAINTENANCE_COST_CR} CR/hr. Pending unbilled: ${pendingText}. Next bill in ${secondsUntilNextBill(state)}s.`;
}

/** Recent expenses (money out) plus the live maintenance bill. */
export function planExpenses(state: GameState): CopilotPlan {
  const expenses = recentEntries(state, (entry) => entry.deltaCredits < 0);
  const lines = expenses.length === 0 ? ['No expenses recorded yet.'] : expenses.map(ledgerLine);
  return readOnlyPlan('List expenses', {
    text: [`Recent expenses:`, ...lines.map((line) => `• ${line}`), billLine(state)].join('\n'),
  });
}

/** Recent income (money in). */
export function planIncome(state: GameState): CopilotPlan {
  const income = recentEntries(state, (entry) => entry.deltaCredits > 0);
  const lines = income.length === 0 ? ['No income recorded yet.'] : income.map(ledgerLine);
  return readOnlyPlan('List income', {
    text: [`Recent income:`, ...lines.map((line) => `• ${line}`)].join('\n'),
  });
}

/** Balance, bankruptcy limit, hourly rate, pending bill and runway. */
export function planFinances(state: GameState): CopilotPlan {
  const runway = runwayHours(state);
  return readOnlyPlan('Report finances', {
    text: [
      `Credits: ${formatCredits(state.credits)} CR (bankruptcy below ${state.bankruptcyCreditLimit} CR).`,
      billLine(state),
      `Runway: about ${runway}h of maintenance bills before bankruptcy. Total earned this run: ${formatCredits(state.totalCreditsEarned)} CR.`,
    ].join('\n'),
  });
}

/** The five most recent credit movements, either way, under the current balance. */
export function planCreditsLog(state: GameState): CopilotPlan {
  const entries = recentEntries(state, () => true);
  const lines =
    entries.length === 0 ? ['No credit movements recorded yet.'] : entries.map(ledgerLine);
  return readOnlyPlan('List recent credits', {
    text: [
      `Credits: ${formatCredits(state.credits)} CR. Recent movements:`,
      ...lines.map((line) => `• ${line}`),
    ].join('\n'),
  });
}

/** Resolve one finance read against `state`. */
export function planFinanceCommand(command: FinanceCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'expenses':
      return planExpenses(state);
    case 'income':
      return planIncome(state);
    case 'finances':
      return planFinances(state);
    case 'credits_log':
      return planCreditsLog(state);
  }
}
