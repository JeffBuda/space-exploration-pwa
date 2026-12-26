/** Mining colonies: opt-in profit-share establishments built from orbit. */
export interface MiningColony {
  readonly bodyId: string;
  /** Locked-in profit-share tier in percent (MIN_PROFIT_SHARE_PCT..MAX_PROFIT_SHARE_PCT). */
  readonly profitSharePct: number;
  /** Game-clock moment the colony activated. */
  readonly establishedAtElapsedSeconds: number;
  /** Profit-share income paid out so far, in whole credits. */
  readonly totalProfitCr: number;
}

/** An in-progress establishment: `progressSeconds` counts up toward whole-percentage tiers. */
export interface ColonyEstablishment {
  readonly bodyId: string;
  /** Seconds invested toward the next whole-percentage tier. */
  readonly progressSeconds: number;
  /** Game-clock moment establishment began. */
  readonly establishedAtElapsedSeconds: number;
}

export type ColonyCriterionId = 'orbiting' | 'no-colony' | 'funds';

/** One rule for building a colony on a body: whether it holds now, and why not when it does not. */
export interface ColonyCriterion {
  readonly id: ColonyCriterionId;
  readonly label: string;
  readonly met: boolean;
  /** Why the rule does not hold yet; null once it is met. */
  readonly reason: string | null;
}

/** What the Colony Status sheet shows for a body. */
export type ColonyStatusView =
  | { readonly kind: 'none' }
  | {
      readonly kind: 'establishing';
      readonly tier: number;
      readonly progressPct: number;
      readonly secondsToNext: number;
      readonly finishable: boolean;
      /** Credits per settled hour the colony would pay if finished at the earned tier. */
      readonly hourlyPayoutCr: number;
      /** The next whole-percentage tier, or null at the top tier. */
      readonly nextTier: number | null;
      /** Credits per settled hour at `nextTier`, or null at the top tier. */
      readonly nextHourlyPayoutCr: number | null;
    }
  | {
      readonly kind: 'active';
      readonly profitSharePct: number;
      readonly totalProfitCr: number;
      readonly hourlyPayoutCr: number;
      readonly ageSeconds: number;
    };

/** The Colony Status view of a build under way. */
export type ColonyEstablishingView = Extract<ColonyStatusView, { readonly kind: 'establishing' }>;
