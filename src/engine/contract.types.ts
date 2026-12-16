/**
 * Spaceport contract (Job Board) types: listings, active contracts and expiry notices. Split
 * out of `gameStateMachine.types` so that file stays within its size budget; that file
 * re-exports these names. Pure types.
 */

// ── Spaceport contracts (Job Board) ──────────────────────────────────────────

export type ContractKind = 'passenger' | 'element_supply';
/** Local = 1–2 hops, Mid-Range = 3–4 hops, Epic = 5+ hops. */
export type ContractDistanceTier = 'local' | 'mid_range' | 'epic';
/** Wall-clock deadline family: sprint 5m–45m, session 2h–12h, multi-day 1d–7d, or none. */
export type ContractDeadlineBucket = 'sprint' | 'session' | 'multi_day' | 'untimed';

export interface ContractListing {
  readonly id: string;
  readonly kind: ContractKind;
  readonly distanceTier: ContractDistanceTier;
  readonly deadlineBucket: ContractDeadlineBucket;
  /** Procedural full name when `kind === 'passenger'`. */
  readonly passengerName?: string;
  /** Periodic Table symbol when `kind === 'element_supply'`. */
  readonly elementSymbol?: string;
  /** Integer units required when `kind === 'element_supply'`. */
  readonly elementQuantity?: number;
  readonly originSystemId: string;
  readonly destinationSystemId: string;
  readonly hopCount: number;
  /** Real wall-clock seconds allowed after acceptance; `null` = no deadline. */
  readonly timeLimitSeconds: number | null;
  /** Whole-integer Credit reward; scales with hop count and deadline urgency. */
  readonly bidCredits: number;
  /** Whole-integer upfront collateral (>= 1) charged on EVERY contract, even untimed ones. */
  readonly depositCredits: number;
}

export interface ActiveContract extends ContractListing {
  /** Game clock (`GameState.elapsedSeconds`) at the moment of acceptance. */
  readonly acceptedAtElapsedSeconds: number;
  /** Wall-clock seconds left; `null` for a contract with no deadline (never expires). */
  readonly remainingSeconds: number | null;
}

export interface ExpiredContractNotice {
  readonly id: string;
  readonly kind: ContractKind;
  /** Passenger full name or "{qty} {Symbol}". */
  readonly title: string;
  readonly originSystemId: string;
  readonly destinationSystemId: string;
  readonly depositCredits: number;
  readonly bidCredits: number;
  /** Whole seconds on the game clock (`GameState.elapsedSeconds`) when it expired. */
  readonly expiredAtTick: number;
}
