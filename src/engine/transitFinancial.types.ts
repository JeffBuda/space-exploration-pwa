/**
 * Leaf type module for end-game outcomes, financial ledger/alerts, and transit confirmation views.
 * Split out of `gameStateMachine.types.ts` to keep that module within its file-line budget.
 */

/** Why a run ended: the Codex was completed, or the balance fell past the bankruptcy limit. */
export type EndGameOutcomeKind = 'CODEX_VICTORY' | 'BANKRUPTCY';

export interface EndGameOutcome {
  readonly outcome: EndGameOutcomeKind;
  readonly reason: EndGameOutcomeKind;
  readonly headline: string;
  readonly narrative: string;
}

/** One signed credit movement; `deltaCredits` is negative for expenses, positive for income. */
export type FinancialLedgerKind =
  | 'MAINTENANCE_BILL'
  | 'DOCKING_FEE'
  | 'TRANSIT_EXPENSE'
  | 'MARKET_BUY'
  | 'MARKET_SELL'
  | 'CONTRACT_DEPOSIT'
  | 'CONTRACT_PAYOUT'
  | 'PROBE_BUY'
  | 'LOAN_TAKEN'
  | 'LOAN_HOURLY_PAYMENT'
  | 'LOAN_PAID_OFF'
  | 'COLONY_ESTABLISH'
  | 'COLONY_REMOVE'
  | 'COLONY_PAYOUT'
  | 'HACK_BREACH'
  | 'HACK_BOT_PAYOUT'
  | 'HACK_BOT_PURCHASE'
  | 'OTHER';

export interface FinancialLedgerEntry {
  readonly id: string;
  readonly timestampElapsedSeconds: number;
  readonly kind: FinancialLedgerKind;
  readonly deltaCredits: number;
  readonly balanceAfter: number;
  readonly systemId: string;
  readonly description: string;
}

export type FinancialAlertKind = 'LOW_BALANCE' | 'NEGATIVE_BALANCE' | 'FINAL_BILL_WARNING';

/** An unacknowledged risk notice, surfaced in the help slot, the Log tab and the away report. */
export interface FinancialAlertNotice {
  readonly id: string;
  readonly kind: FinancialAlertKind;
  readonly message: string;
  readonly triggeredAtElapsedSeconds: number;
  /** Seconds until the bill that would breach the bankruptcy limit; only on `FINAL_BILL_WARNING`. */
  readonly secondsUntilFinalBill?: number;
}

/** One leg about to be flown: its destination, energy cost and warp duration. */
export interface TransitLegInput {
  readonly fromNodeId?: string;
  readonly toNodeId: string;
  readonly energyCost: number;
  readonly durationSeconds: number;
}

/** Which departure flavor the confirmation modal shows, worst first. */
export type TransitConfirmationVariant =
  'insufficient_energy' | 'debt_warning' | 'both_low' | 'low_energy' | 'low_credits' | 'standard';

/** Everything the transit confirmation modal prints, already computed by the pure engine helper. */
export interface TransitConfirmationView {
  readonly currentSystemName: string;
  readonly destinationSystemName: string;
  readonly travelDurationSeconds: number;
  readonly travelDuration: string;
  readonly energyCost: number;
  readonly currentEnergy: number;
  readonly projectedEnergyAfterLaunch: number;
  readonly upfrontExpenseCredits: number;
  readonly currentCredits: number;
  readonly projectedCreditsAfterDeparture: number;
  readonly energyShortfall: number;
  readonly variant: TransitConfirmationVariant;
  /** False when energy is short or the upfront burn would breach the bankruptcy limit. */
  readonly canDepart: boolean;
  readonly isLowEnergy: boolean;
  readonly isCreditStrained: boolean;
  readonly isDebtWarning: boolean;
  /** Seconds to the nearest timed-contract deadline, or null when none is timed. */
  readonly nearestContractRemainingSeconds: number | null;
  /** True when the leg is not known-clear (known pirated, or an unknown non-Sol lane). */
  readonly hasPirateRisk: boolean;
  /** True only when the lane is known pirated (never the seeded truth). */
  readonly pirateLaneKnown: boolean;
}
