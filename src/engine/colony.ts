/**
 * Mining colonies: opt-in profit-share establishments built from orbit.
 *
 * Pure and copy-on-write, like every engine module: no React, DOM, `Date`,
 * `Math.random` or in-place mutation. Establishment counts up through
 * whole-percentage profit-share tiers on an exponential clock; each additional
 * tier costs `FIRST_TIER_BUILD_SECONDS * TIER_BUILD_TIME_MULTIPLIER^(tier - 1)` seconds.
 * A build only runs while the ship orbits its body: the moment the ship leaves, the colony is
 * done and locks in the whole tier earned so far (a partial tier counts for nothing).
 */
import { lookup } from '@/lib/records';
import {
  COLONY_CONSTANTS,
  FALLBACK_STATIC_AVERAGE_CREDITS,
  MAX_FINANCIAL_LEDGER_ENTRIES,
} from './constants';
import { TIMER_EPSILON } from './clock';
import {
  applyCreditDelta,
  checkBankruptcy,
  evaluateFinancialAlerts,
  uniqueLedgerEntryId,
} from './financials';
import type { CelestialBody, FinancialLedgerEntry, GameState } from './gameStateMachine.types';
import type { ColonyCriterion, ColonyCriterionId, ColonyStatusView } from './colony.types';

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

// ── Establishment time math ────────────────────────────────────────────────

/** Seconds needed to advance from tier `tier - 1` to `tier`. */
export function tierTimeSeconds(tier: number): number {
  return (
    COLONY_CONSTANTS.FIRST_TIER_BUILD_SECONDS *
    Math.pow(COLONY_CONSTANTS.TIER_BUILD_TIME_MULTIPLIER, tier - 1)
  );
}

/** Total seconds needed to reach `tier` from 0% (0 for tier 0). */
export function cumulativeTimeSeconds(tier: number): number {
  if (tier <= 0) return 0;
  const { FIRST_TIER_BUILD_SECONDS: base, TIER_BUILD_TIME_MULTIPLIER: mult } = COLONY_CONSTANTS;
  return (base * (Math.pow(mult, tier) - 1)) / (mult - 1);
}

/** The highest whole-percentage tier fully earned by `progressSeconds` (0..MAX). */
export function earnedProfitSharePct(progressSeconds: number): number {
  return Array.from(
    { length: COLONY_CONSTANTS.MAX_PROFIT_SHARE_PCT },
    (_, index) => index + 1
  ).reduce(
    (tier, candidate) =>
      cumulativeTimeSeconds(candidate) <= progressSeconds + TIMER_EPSILON ? candidate : tier,
    0
  );
}

/** Progress toward the next tier: earned tier, percent of the step complete, seconds left. */
export function progressToNextTier(establishment: ColonyEstablishment): {
  readonly tier: number;
  readonly progressPct: number;
  readonly secondsToNext: number;
} {
  const tier = earnedProfitSharePct(establishment.progressSeconds);
  const base = cumulativeTimeSeconds(tier);
  const progress = Math.max(0, establishment.progressSeconds - base);
  if (tier >= COLONY_CONSTANTS.MAX_PROFIT_SHARE_PCT) {
    return { tier, progressPct: 100, secondsToNext: 0 };
  }
  const step = tierTimeSeconds(tier + 1);
  return {
    tier,
    progressPct: Math.min(100, Math.max(0, (progress / step) * 100)),
    secondsToNext: Math.max(0, step - progress),
  };
}

// ── Establishment advancement ──────────────────────────────────────────────

/** True while the ship orbits `bodyId`: the one state in which a colony build runs. */
export function isOrbitingBody(state: GameState, bodyId: string): boolean {
  return state.gamePhase === 'ORBITING_BODY' && state.selectedBodyId === bodyId;
}

/** Advance every build still being established (its body orbited) by `seconds`, capped at the final tier. */
export function advanceColonyBuild(state: GameState, seconds: number): GameState {
  const builds = state.colonyEstablishments;
  if (builds.length === 0 || seconds <= 0) return state;
  const cap = cumulativeTimeSeconds(COLONY_CONSTANTS.MAX_PROFIT_SHARE_PCT);
  const advanced = builds.map((build) => {
    if (!isOrbitingBody(state, build.bodyId)) return build;
    const progressSeconds = Math.min(cap, build.progressSeconds + seconds);
    return progressSeconds === build.progressSeconds ? build : { ...build, progressSeconds };
  });
  return advanced.every((build, index) => build === builds[index])
    ? state
    : { ...state, colonyEstablishments: advanced };
}

// ── Eligibility ────────────────────────────────────────────────────────────

function bodiesOfSystem(state: GameState): readonly CelestialBody[] {
  return lookup(state.universeBodies, state.currentLocationId) ?? [];
}

function bodyOfSystem(state: GameState, bodyId: string): CelestialBody | undefined {
  return bodiesOfSystem(state).find((body) => body.id === bodyId);
}

/** A body anywhere in the universe: a running establishment may sit in another system. */
export function bodyAnywhere(state: GameState, bodyId: string): CelestialBody | undefined {
  for (const bodies of Object.values(state.universeBodies)) {
    const body = bodies.find((candidate) => candidate.id === bodyId);
    if (body) return body;
  }
  return undefined;
}

export function colonyOnBody(state: GameState, bodyId: string): MiningColony | undefined {
  return state.colonies.find((colony) => colony.bodyId === bodyId);
}

/** The build under way on `bodyId`: any number of bodies may be built at the same time. */
export function establishmentOf(state: GameState, bodyId: string): ColonyEstablishment | undefined {
  return state.colonyEstablishments.find((build) => build.bodyId === bodyId);
}

function establishmentsWithout(state: GameState, bodyId: string): readonly ColonyEstablishment[] {
  return state.colonyEstablishments.filter((build) => build.bodyId !== bodyId);
}

function criterion(
  id: ColonyCriterionId,
  label: string,
  met: boolean,
  reason: string
): ColonyCriterion {
  return { id, label, met, reason: met ? null : reason };
}

/**
 * The rules for a colony on `bodyId`, in the order the player meets them. Any planet or moon
 * qualifies: scanning and minable elements are not required, and builds on other
 * bodies never get in the way.
 */
export function colonyCriteria(state: GameState, bodyId: string): readonly ColonyCriterion[] {
  const body = bodyOfSystem(state, bodyId);
  const name = body?.name ?? 'This body';
  const cost = COLONY_CONSTANTS.ESTABLISH_COST_CR;
  return [
    criterion(
      'orbiting',
      'Orbiting this body',
      body !== undefined && isOrbitingBody(state, bodyId),
      body === undefined
        ? `That body isn't in this system.`
        : 'Establish a colony from the orbit screen — select a body first.'
    ),
    criterion(
      'no-colony',
      'No colony on it yet',
      colonyOnBody(state, bodyId) === undefined && establishmentOf(state, bodyId) === undefined,
      colonyOnBody(state, bodyId) === undefined
        ? `A mining colony is already being built on ${name}.`
        : `${name} already has a mining colony.`
    ),
    criterion(
      'funds',
      `${cost} CR upfront`,
      state.credits >= cost,
      `Establishing a colony costs ${cost} CR; you have ${Math.floor(state.credits)} CR.`
    ),
  ];
}

/** Why a new establishment cannot begin on `bodyId`, or null when it can. */
export function establishBlocker(state: GameState, bodyId: string): string | null {
  return colonyCriteria(state, bodyId).find((rule) => rule.reason !== null)?.reason ?? null;
}

export function colonyStatusView(state: GameState, bodyId: string): ColonyStatusView {
  const colony = colonyOnBody(state, bodyId);
  if (colony) {
    return {
      kind: 'active',
      profitSharePct: colony.profitSharePct,
      totalProfitCr: colony.totalProfitCr,
      hourlyPayoutCr: colonyPayoutCreditsPerHour(colony, state),
      ageSeconds: Math.max(0, state.elapsedSeconds - colony.establishedAtElapsedSeconds),
    };
  }
  const establishment = establishmentOf(state, bodyId);
  if (establishment) {
    const view = progressToNextTier(establishment);
    const nextTier = view.tier < COLONY_CONSTANTS.MAX_PROFIT_SHARE_PCT ? view.tier + 1 : null;
    return {
      kind: 'establishing',
      tier: view.tier,
      progressPct: view.progressPct,
      secondsToNext: view.secondsToNext,
      finishable: view.tier >= COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT,
      hourlyPayoutCr: colonyPayoutAtTier(state, view.tier),
      nextTier,
      nextHourlyPayoutCr: nextTier === null ? null : colonyPayoutAtTier(state, nextTier),
    };
  }
  return { kind: 'none' };
}

/** Adds each colony's share of this hour's payouts to its running total. */
export function creditColonyProfit(
  state: GameState,
  payouts: readonly { readonly colony: MiningColony; readonly payout: number }[]
): GameState {
  if (payouts.length === 0) return state;
  return {
    ...state,
    colonies: state.colonies.map((colony) => {
      const paid = payouts
        .filter((entry) => entry.colony.bodyId === colony.bodyId)
        .reduce((sum, entry) => sum + entry.payout, 0);
      return paid === 0 ? colony : { ...colony, totalProfitCr: colony.totalProfitCr + paid };
    }),
  };
}

// ── Baseline price ─────────────────────────────────────────────────────────

/**
 * Static baseline price of one element: the mean of every listed quote's bid/ask midpoint across
 * all spaceports, deterministic from the generated universe and the same for every colony
 * (port-independent). Falls back to a constant when nothing is quoted.
 */
export function staticBaselineElementPrice(universe: Pick<GameState, 'portMarkets'>): number {
  const midpoints = Object.values(universe.portMarkets).flatMap((listing) =>
    Object.values(listing).map((quote) => (quote.bid + quote.ask) / 2)
  );
  if (midpoints.length === 0) return FALLBACK_STATIC_AVERAGE_CREDITS;
  const mean = midpoints.reduce((sum, price) => sum + price, 0) / midpoints.length;
  return Math.round(mean * 100) / 100;
}

/** Credits a colony locked in at `profitSharePct` yields per settled hour (whole credits, floored). */
export function colonyPayoutAtTier(state: GameState, profitSharePct: number): number {
  return Math.floor(
    COLONY_CONSTANTS.PAYOUT_ELEMENT_UNITS_PER_HOUR *
      staticBaselineElementPrice(state) *
      (profitSharePct / 100)
  );
}

/** Credits one active colony yields per settled hour (whole credits, floored). */
export function colonyPayoutCreditsPerHour(colony: MiningColony, state: GameState): number {
  return colonyPayoutAtTier(state, colony.profitSharePct);
}

// ── Actions ────────────────────────────────────────────────────────────────

export function bodyNameOf(state: GameState, bodyId: string): string {
  return bodyAnywhere(state, bodyId)?.name ?? bodyId;
}

export function bodySystemId(state: GameState, bodyId: string): string | undefined {
  return bodyAnywhere(state, bodyId)?.systemId;
}

export function handleEstablishColony(state: GameState, bodyId: string): GameState {
  const blocker = establishBlocker(state, bodyId);
  if (blocker !== null) return state;
  const cost = COLONY_CONSTANTS.ESTABLISH_COST_CR;
  const charged = applyCreditDelta(state, {
    kind: 'COLONY_ESTABLISH',
    deltaCredits: -cost,
    description: `Established mining colony on ${bodyNameOf(state, bodyId)} (-${cost} CR)`,
    countsAsEarned: false,
    systemId: state.currentLocationId,
  });
  const warned = evaluateFinancialAlerts(charged, state.elapsedSeconds);
  const afterBankruptcy = checkBankruptcy(warned);
  return {
    ...afterBankruptcy,
    colonyEstablishments: [
      ...afterBankruptcy.colonyEstablishments,
      { bodyId, progressSeconds: 0, establishedAtElapsedSeconds: afterBankruptcy.elapsedSeconds },
    ],
  };
}

/** A ledger line for a colony milestone, stamped in the system the body belongs to. */
function colonyLedgerEntry(
  state: GameState,
  kind: 'COLONY_ESTABLISH' | 'COLONY_REMOVE',
  bodyId: string,
  description: string
): FinancialLedgerEntry {
  return {
    id: uniqueLedgerEntryId(
      state,
      `${kind}-${state.financialLedger.length}-${state.elapsedSeconds}`
    ),
    timestampElapsedSeconds: state.elapsedSeconds,
    kind,
    deltaCredits: 0,
    balanceAfter: state.credits,
    systemId: bodySystemId(state, bodyId) ?? state.currentLocationId,
    description,
  };
}

/** Turns the build on `bodyId` into an active colony at `profitSharePct`. */
function activateColony(state: GameState, bodyId: string, profitSharePct: number): GameState {
  const entry = colonyLedgerEntry(
    state,
    'COLONY_ESTABLISH',
    bodyId,
    `Mining colony active on ${bodyNameOf(state, bodyId)} — ${profitSharePct}% profit share`
  );
  return {
    ...state,
    colonyEstablishments: establishmentsWithout(state, bodyId),
    colonies: [
      ...state.colonies,
      {
        bodyId,
        profitSharePct,
        establishedAtElapsedSeconds: state.elapsedSeconds,
        totalProfitCr: 0,
      },
    ],
    financialLedger: [...state.financialLedger, entry].slice(-MAX_FINANCIAL_LEDGER_ENTRIES),
  };
}

export function handleFinishColony(state: GameState, bodyId: string): GameState {
  const establishment = establishmentOf(state, bodyId);
  if (!establishment || !isOrbitingBody(state, bodyId)) return state;
  const profitSharePct = earnedProfitSharePct(establishment.progressSeconds);
  if (profitSharePct < COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT) return state;
  return activateColony(state, bodyId, profitSharePct);
}

/**
 * Removes the colony on `bodyId`, or cancels the build under way there. Nothing is refunded:
 * the upfront cost and any earned tier are gone, and the body can be settled again. Allowed
 * wherever the ship is.
 */
export function handleRemoveColony(state: GameState, bodyId: string): GameState {
  if (state.gamePhase === 'END_GAME') return state;
  const colony = colonyOnBody(state, bodyId);
  const establishment = establishmentOf(state, bodyId);
  if (colony === undefined && establishment === undefined) return state;
  const name = bodyNameOf(state, bodyId);
  const entry = colonyLedgerEntry(
    state,
    'COLONY_REMOVE',
    bodyId,
    colony === undefined
      ? `Cancelled the mining colony build on ${name}`
      : `Removed the mining colony on ${name}`
  );
  return {
    ...state,
    colonies: state.colonies.filter((candidate) => candidate.bodyId !== bodyId),
    colonyEstablishments: establishmentsWithout(state, bodyId),
    financialLedger: [...state.financialLedger, entry].slice(-MAX_FINANCIAL_LEDGER_ENTRIES),
  };
}

/** Ends a build whose body is no longer orbited: the whole tier earned is locked in, or nothing. */
function settleBuild(state: GameState, build: ColonyEstablishment): GameState {
  const profitSharePct = earnedProfitSharePct(build.progressSeconds);
  if (profitSharePct >= COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT) {
    return activateColony(state, build.bodyId, profitSharePct);
  }
  const entry = colonyLedgerEntry(
    state,
    'COLONY_REMOVE',
    build.bodyId,
    `Left ${bodyNameOf(state, build.bodyId)} before the colony earned ${COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT}% — build lost`
  );
  return {
    ...state,
    colonyEstablishments: establishmentsWithout(state, build.bodyId),
    financialLedger: [...state.financialLedger, entry].slice(-MAX_FINANCIAL_LEDGER_ENTRIES),
  };
}

/**
 * Finishes every build whose body the ship no longer orbits. The reducer runs it after every
 * action, so any way of leaving (back to the system, landing, a scan run, a saved game that was
 * closed elsewhere) ends the build the same way. Returns `state` itself when nothing ended.
 */
export function settleColonyBuilds(state: GameState): GameState {
  return state.colonyEstablishments
    .filter((build) => !isOrbitingBody(state, build.bodyId))
    .reduce((settled, build) => settleBuild(settled, build), state);
}
