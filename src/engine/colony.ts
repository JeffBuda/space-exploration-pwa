/**
 * Mining colonies: opt-in profit-share establishments built from orbit.
 *
 * Pure and copy-on-write, like every engine module: no React, DOM, `Date`,
 * `Math.random` or in-place mutation. Establishment counts up through
 * whole-percentage profit-share tiers on an exponential clock; each additional
 * tier costs `BASE_BUILD_SECONDS * TIER_TIME_MULTIPLIER^(tier - 1)` seconds.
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
import type {
  CelestialBody,
  FinancialLedgerEntry,
  GameAction,
  GameState,
} from './gameStateMachine.types';
import type { PortPrice } from './portMarket.types';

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

// ── Establishment time math ────────────────────────────────────────────────

/** Seconds needed to advance from tier `tier - 1` to `tier`. */
export function tierTimeSeconds(tier: number): number {
  return (
    COLONY_CONSTANTS.BASE_BUILD_SECONDS * Math.pow(COLONY_CONSTANTS.TIER_TIME_MULTIPLIER, tier - 1)
  );
}

/** Total seconds needed to reach `tier` from 0% (0 for tier 0). */
export function cumulativeTimeSeconds(tier: number): number {
  if (tier <= 0) return 0;
  const { BASE_BUILD_SECONDS: base, TIER_TIME_MULTIPLIER: mult } = COLONY_CONSTANTS;
  return (base * (Math.pow(mult, tier) - 1)) / (mult - 1);
}

/** The highest whole-percentage tier fully earned by `progressSeconds` (0..MAX). */
export function earnedProfitSharePct(progressSeconds: number): number {
  return Array.from({ length: COLONY_CONSTANTS.MAX_SHARE_PCT }, (_, index) => index + 1).reduce(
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
  if (tier >= COLONY_CONSTANTS.MAX_SHARE_PCT) {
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

/** Advance the in-progress establishment by `seconds`, capped at the final tier. */
export function advanceColonyBuild(state: GameState, seconds: number): GameState {
  const establishment = state.colonyEstablishment;
  if (!establishment || seconds <= 0) return state;
  const cap = cumulativeTimeSeconds(COLONY_CONSTANTS.MAX_SHARE_PCT);
  const progressSeconds = Math.min(cap, establishment.progressSeconds + seconds);
  if (progressSeconds === establishment.progressSeconds) return state;
  return {
    ...state,
    colonyEstablishment: { ...establishment, progressSeconds },
  };
}

// ── Eligibility ────────────────────────────────────────────────────────────

function bodiesOfSystem(state: GameState): readonly CelestialBody[] {
  return lookup(state.universeBodies, state.currentLocationId) ?? [];
}

function bodyOfSystem(state: GameState, bodyId: string): CelestialBody | undefined {
  return bodiesOfSystem(state).find((body) => body.id === bodyId);
}

export function colonyOnBody(state: GameState, bodyId: string): MiningColony | undefined {
  return state.colonies.find((colony) => colony.bodyId === bodyId);
}

export function establishmentOf(state: GameState, bodyId: string): ColonyEstablishment | undefined {
  return state.colonyEstablishment?.bodyId === bodyId ? state.colonyEstablishment : undefined;
}

/** Why a new establishment cannot begin on `bodyId`, or null when it can. */
export function establishBlocker(state: GameState, bodyId: string): string | null {
  if (state.gamePhase !== 'ORBITING_BODY') {
    return 'Establish a colony from the orbit screen — select a body first.';
  }
  const body = bodyOfSystem(state, bodyId);
  if (!body) return `That body isn't in this system.`;
  if (body.safety !== 'Safe')
    return `${body.name} is unsafe — colonies can only be built on Safe bodies.`;
  if (body.minableElements.length === 0) return `${body.name} has no minable elements.`;
  if (!state.scannedBodyIds.includes(bodyId)) {
    return `Scan ${body.name} first — say "scan".`;
  }
  if (colonyOnBody(state, bodyId)) return `${body.name} already has a mining colony.`;
  if (state.colonyEstablishment !== null) {
    const other = bodyOfSystem(state, state.colonyEstablishment.bodyId);
    return `An establishment is already in progress on ${other?.name ?? state.colonyEstablishment.bodyId}.`;
  }
  if (state.credits < COLONY_CONSTANTS.BASE_ESTABLISH_COST_CR) {
    return `Establishing a colony costs ${COLONY_CONSTANTS.BASE_ESTABLISH_COST_CR} CR; you have ${Math.floor(state.credits)} CR.`;
  }
  return null;
}

// ── Baseline price ─────────────────────────────────────────────────────────

/**
 * Static baseline price of one element: the mean of every port's bid/ask midpoint,
 * deterministic from the generated universe and the same for every colony
 * (port-independent). Falls back to a constant when nothing is quoted.
 */
export function staticBaselineElementPrice(
  universe: Pick<GameState, 'universeNodes' | 'portMarkets'>
): number {
  const result = Object.values(universe.universeNodes).reduce<{ sum: number; count: number }>(
    (acc, node) => {
      if (!node.hasSpaceport) return acc;
      const market = lookup(universe.portMarkets, node.id);
      const prices = market?.prices;
      if (prices === undefined) return acc;
      return {
        sum:
          acc.sum +
          Object.entries(prices).reduce(
            (inner, [, quote]: [string, PortPrice]) => inner + (quote.bid + quote.ask) / 2,
            0
          ),
        count: acc.count + Object.entries(prices).length,
      };
    },
    { sum: 0, count: 0 }
  );
  if (result.count === 0) return FALLBACK_STATIC_AVERAGE_CREDITS;
  return Math.round((result.sum / result.count) * 100) / 100;
}

/** Credits one active colony yields per settled hour (whole credits, floored). */
export function colonyPayoutCreditsPerHour(colony: MiningColony, state: GameState): number {
  return Math.floor(
    COLONY_CONSTANTS.PAYOUT_ELEMENTS_PER_HOUR *
      staticBaselineElementPrice(state) *
      (colony.profitSharePct / 100)
  );
}

// ── Actions ────────────────────────────────────────────────────────────────

export function bodyNameOf(state: GameState, bodyId: string): string {
  const body = bodyOfSystem(state, bodyId);
  return body?.name ?? bodyId;
}

export function bodySystemId(state: GameState, bodyId: string): string | undefined {
  for (const bodies of Object.values(state.universeBodies)) {
    const body = bodies.find((b) => b.id === bodyId);
    if (body) return body.systemId;
  }
  return undefined;
}

export function handleEstablishColony(state: GameState, action: GameAction): GameState {
  const bodyId = (action as { payload: { bodyId: string } }).payload.bodyId;
  const blocker = establishBlocker(state, bodyId);
  if (blocker !== null) return state;
  const cost = COLONY_CONSTANTS.BASE_ESTABLISH_COST_CR;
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
    colonyEstablishment: {
      bodyId,
      progressSeconds: 0,
      establishedAtElapsedSeconds: afterBankruptcy.elapsedSeconds,
    },
  };
}

export function handleFinishColony(state: GameState, action: GameAction): GameState {
  const bodyId = (action as { payload: { bodyId: string } }).payload.bodyId;
  const establishment = establishmentOf(state, bodyId);
  if (!establishment) return state;
  if (state.gamePhase !== 'ORBITING_BODY' || state.selectedBodyId !== bodyId) return state;
  const profitSharePct = earnedProfitSharePct(establishment.progressSeconds);
  if (profitSharePct < COLONY_CONSTANTS.MIN_SHARE_PCT) return state;
  const entry: FinancialLedgerEntry = {
    id: uniqueLedgerEntryId(
      state,
      `COLONY_ESTABLISH-${state.financialLedger.length}-${state.elapsedSeconds}`
    ),
    timestampElapsedSeconds: state.elapsedSeconds,
    kind: 'COLONY_ESTABLISH',
    deltaCredits: 0,
    balanceAfter: state.credits,
    systemId: state.currentLocationId,
    description: `Mining colony active on ${bodyNameOf(state, bodyId)} — ${profitSharePct}% profit share`,
  };
  return {
    ...state,
    colonyEstablishment: null,
    colonies: [
      ...state.colonies,
      { bodyId, profitSharePct, establishedAtElapsedSeconds: state.elapsedSeconds },
    ],
    financialLedger: [...state.financialLedger, entry].slice(-MAX_FINANCIAL_LEDGER_ENTRIES),
  };
}
