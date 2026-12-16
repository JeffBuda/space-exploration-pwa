/**
 * The captain's balance sheet, computed on demand from the state: what the ship
 * owns (credits on hand and cargo at static average prices) against what it owes
 * (bank loans at today's payoff, plus any overdraft). All lines are whole credits.
 */
import type { GameState } from './gameStateMachine.types';
import { cargoValueAtStaticAverages, getLoanPayoffCredits } from './loans';

export interface BalanceSheetLine {
  readonly label: string;
  readonly credits: number;
}

export interface BalanceSheet {
  readonly assets: readonly BalanceSheetLine[];
  readonly liabilities: readonly BalanceSheetLine[];
  readonly totalAssetsCredits: number;
  readonly totalLiabilitiesCredits: number;
  /** Total assets minus total liabilities: `credits + cargo - debt`, where debt counts overdrafts. */
  readonly netWorthCredits: number;
}

const sum = (lines: readonly BalanceSheetLine[]): number =>
  lines.reduce((total, line) => total + line.credits, 0);

export function getBalanceSheet(state: GameState): BalanceSheet {
  const cash = Math.floor(state.credits);
  const assets: readonly BalanceSheetLine[] = [
    { label: 'Credits on hand', credits: Math.max(0, cash) },
    { label: 'Cargo at average prices', credits: Math.round(cargoValueAtStaticAverages(state)) },
  ];
  const loanDebt = state.activeLoans.reduce((total, loan) => total + getLoanPayoffCredits(loan), 0);
  const liabilities: readonly BalanceSheetLine[] = [
    { label: 'Bank loans (payoff today)', credits: loanDebt },
    { label: 'Overdraft', credits: Math.max(0, -cash) },
  ];
  const totalAssetsCredits = sum(assets);
  const totalLiabilitiesCredits = sum(liabilities);
  return {
    assets,
    liabilities,
    totalAssetsCredits,
    totalLiabilitiesCredits,
    netWorthCredits: totalAssetsCredits - totalLiabilitiesCredits,
  };
}

/** On-demand net worth in whole credits; negative credits and loan debt both count against it. */
export function getNetWorth(state: GameState): number {
  return getBalanceSheet(state).netWorthCredits;
}
