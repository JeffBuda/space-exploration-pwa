/** The Financials panel's content, shaped by the app layer from the engine's balance sheet. */
export interface FinancialsLine {
  readonly label: string;
  readonly credits: number;
}

/** One established mining colony, as the Financials list shows it. */
export interface FinancialsColony {
  readonly bodyId: string;
  readonly bodyName: string;
  readonly profitSharePct: number;
  /** Credits it pays per settled hour. */
  readonly hourlyPayoutCr: number;
  /** Profit-share income paid out so far. */
  readonly totalProfitCr: number;
}

export interface FinancialsView {
  readonly assets: readonly FinancialsLine[];
  readonly liabilities: readonly FinancialsLine[];
  readonly totalAssetsCredits: number;
  readonly totalLiabilitiesCredits: number;
  readonly netWorthCredits: number;
  /** Maintenance plus the loan installments due by the next hourly bill. */
  readonly nextHourBillsCredits: number;
  /** Whole hours the credits last before the bills breach the bankruptcy limit. */
  readonly runwayHours: number;
  /** Every established colony, oldest first. */
  readonly colonies: readonly FinancialsColony[];
}
