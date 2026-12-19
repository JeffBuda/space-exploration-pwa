/** Mining colonies: opt-in profit-share establishments built from orbit. */
export interface MiningColony {
  readonly bodyId: string;
  /** Locked-in profit-share tier in percent (COLONY_MIN_SHARE_PCT..COLONY_MAX_SHARE_PCT). */
  readonly profitSharePct: number;
  /** Game-clock moment the colony activated. */
  readonly establishedAtElapsedSeconds: number;
}

/** An in-progress establishment: `progressSeconds` counts up toward whole-percentage tiers. */
export interface ColonyEstablishment {
  readonly bodyId: string;
  /** Seconds invested toward the next whole-percentage tier. */
  readonly progressSeconds: number;
  /** Game-clock moment establishment began. */
  readonly establishedAtElapsedSeconds: number;
}
