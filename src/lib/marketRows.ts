/**
 * View-model helpers for the Spaceport Market list: the rows (unmanned probes first, then
 * every element) and how many units one Buy / Sell tap trades. Pure functions.
 */
import type { ActiveContract } from '@/engine/gameStateMachine.types';
import type { ProbeTierId } from '@/engine/probe.types';
import type { PortMarket } from '@/engine/portMarket.types';
import { PROBE_SPECS, PROBE_TIER_IDS, type ProbeInventory } from '@/lib/probeView';
import { lookup } from '@/lib/records';

export type MarketFilter = 'all' | 'hold' | 'codex' | 'rare';

export const MARKET_FILTER_OPTIONS: readonly { value: MarketFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'hold', label: 'In hold' },
  { value: 'codex', label: '★ For Codex' },
  { value: 'rare', label: 'Rare+' },
];

/** The pill value as a filter; an empty value (pill toggled off) falls back to All. */
export function parseMarketFilter(value: string): MarketFilter {
  return MARKET_FILTER_OPTIONS.find((option) => option.value === value)?.value ?? 'all';
}

export type TradeMode = 'buy' | 'sell';

/** Ask is generated in [+10%, +80%] of the baseline; at or below this it is the cheap half. */
const CHEAP_ASK_PCT = 30;

const RARE_PLUS = new Set(['rare', 'epic', 'legendary']);

/** What the player already has, so a row can say "★ New" or "needed for a contract". */
export interface MarketContext {
  readonly discoveredIds: readonly number[];
  readonly neededSymbols: ReadonlySet<string>;
}

const NO_CONTEXT: MarketContext = { discoveredIds: [], neededSymbols: new Set() };

/** Element symbols that an accepted contract still asks for. */
export function neededContractSymbols(
  contracts: readonly Pick<ActiveContract, 'kind' | 'elementSymbol'>[]
): ReadonlySet<string> {
  return new Set(
    contracts.flatMap((contract) =>
      contract.kind !== 'passenger' && contract.elementSymbol ? [contract.elementSymbol] : []
    )
  );
}

interface MarketRowBase {
  readonly id: string;
  readonly name: string;
  readonly abbreviation: string;
  readonly rarity: string;
  /** Port bid; `null` when the port does not buy it (probes cannot be sold back). */
  readonly bid: number | null;
  readonly ask: number;
  readonly owned: number;
  /** Rounded % the ask / bid sits above (+) or below (-) the element's baseline; null for probes. */
  readonly askVsAveragePct: number | null;
  readonly bidVsAveragePct: number | null;
  /** True when buying this would add a new element to the Codex. */
  readonly isNewForCodex: boolean;
  readonly neededForContract: boolean;
}

export interface ElementMarketRow extends MarketRowBase {
  readonly kind: 'element';
  readonly symbol: string;
  readonly atomicNumber: number;
}

export interface ProbeMarketRow extends MarketRowBase {
  readonly kind: 'probe';
  readonly tierId: ProbeTierId;
}

export type MarketRow = ElementMarketRow | ProbeMarketRow;

/** Short symbol per probe tier, shown where an element shows its chemical symbol. */
const PROBE_ABBREVIATIONS: Readonly<Record<ProbeTierId, string>> = {
  recon_mk1: 'MK1',
  recon_mk2: 'MK2',
  recon_mk3: 'MK3',
};

function probeRows(owned: ProbeInventory): ProbeMarketRow[] {
  return PROBE_TIER_IDS.map((tierId) => ({
    kind: 'probe',
    id: `probe-${tierId}`,
    tierId,
    name: PROBE_SPECS[tierId].name,
    abbreviation: PROBE_ABBREVIATIONS[tierId],
    rarity: 'probe',
    bid: null,
    ask: PROBE_SPECS[tierId].costCredits,
    owned: owned[tierId],
    askVsAveragePct: null,
    bidVsAveragePct: null,
    isNewForCodex: false,
    neededForContract: false,
  }));
}

function pctVsBaseline(price: number, baseline: number): number | null {
  return baseline > 0 ? Math.round((price / baseline - 1) * 100) : null;
}

function elementRows(
  market: PortMarket,
  cargoHold: readonly { symbol: string; quantity: number }[],
  context: MarketContext
): ElementMarketRow[] {
  return Object.values(market.prices).map((price) => ({
    kind: 'element',
    id: price.symbol,
    symbol: price.symbol,
    atomicNumber: price.atomicNumber,
    name: price.name,
    abbreviation: price.symbol,
    rarity: price.rarity,
    bid: price.bid,
    ask: price.ask,
    owned: cargoHold.find((slot) => slot.symbol === price.symbol)?.quantity ?? 0,
    askVsAveragePct: pctVsBaseline(price.ask, price.baselineValue),
    bidVsAveragePct: pctVsBaseline(price.bid, price.baselineValue),
    isNewForCodex: !context.discoveredIds.includes(price.atomicNumber),
    neededForContract: context.neededSymbols.has(price.symbol),
  }));
}

/** Held elements this port does not list: they can only be sold at another Spaceport. */
export function untradedHoldings(
  market: PortMarket,
  cargoHold: readonly { symbol: string; quantity: number }[]
): { symbol: string; quantity: number }[] {
  return cargoHold.filter(
    (slot) => slot.quantity > 0 && lookup(market.prices, slot.symbol) === undefined
  );
}

/** Probe rows (when the port sells them) followed by one row per element in the market. */
export function buildMarketRows(
  market: PortMarket,
  cargoHold: readonly { symbol: string; quantity: number }[] = [],
  probeOwned?: ProbeInventory,
  context: MarketContext = NO_CONTEXT
): MarketRow[] {
  return [...(probeOwned ? probeRows(probeOwned) : []), ...elementRows(market, cargoHold, context)];
}

function matchesFilter(row: MarketRow, filter: MarketFilter): boolean {
  if (filter === 'hold') return row.owned > 0;
  if (filter === 'codex') return row.isNewForCodex;
  if (filter === 'rare') return row.kind === 'element' && RARE_PLUS.has(row.rarity);
  return true;
}

/** Rows whose name or symbol contains `query` (any case) and that pass the filter pill. */
export function filterMarketRows(
  rows: readonly MarketRow[],
  query: string,
  filter: MarketFilter
): MarketRow[] {
  const needle = query.trim().toLowerCase();
  return rows.filter(
    (row) =>
      matchesFilter(row, filter) &&
      (needle === '' ||
        row.name.toLowerCase().includes(needle) ||
        row.abbreviation.toLowerCase().includes(needle))
  );
}

/** True when the ask is in the cheap half of the generated range. */
export function isCheapAsk(row: MarketRow): boolean {
  return row.askVsAveragePct !== null && row.askVsAveragePct <= CHEAP_ASK_PCT;
}

export interface TradeQuote {
  /** The most units this trade can move: what credits cover (buy) or what is held (sell). */
  readonly maxQuantity: number;
  readonly quantity: number;
  readonly unitPrice: number | null;
  readonly total: number;
  readonly creditsAfter: number;
  readonly holdAfter: number;
  /** Why the trade cannot go ahead, or null when it can. */
  readonly blockedReason: string | null;
}

function blockedReason(
  mode: TradeMode,
  unitPrice: number | null,
  maxQuantity: number,
  total: number
): string | null {
  if (unitPrice === null) return 'The port does not buy this.';
  if (!Number.isInteger(unitPrice) || !Number.isInteger(total)) {
    return 'Prices must be whole credits.';
  }
  if (maxQuantity >= 1) return null;
  return mode === 'buy' ? 'Not enough credits for one unit.' : 'Nothing in your hold to sell.';
}

/** Price one trade: the quantity is clamped to what is affordable (buy) or held (sell). */
export function quoteTrade(
  row: MarketRow,
  mode: TradeMode,
  requested: number,
  credits: number
): TradeQuote {
  const unitPrice = mode === 'buy' ? row.ask : row.bid;
  const affordable = unitPrice !== null && unitPrice > 0 ? Math.floor(credits / unitPrice) : 0;
  const maxQuantity = mode === 'buy' ? affordable : unitPrice === null ? 0 : row.owned;
  const quantity = Math.max(Math.min(Math.floor(requested), maxQuantity), Math.min(1, maxQuantity));
  const total = quantity * (unitPrice ?? 0);
  const sign = mode === 'buy' ? -1 : 1;
  return {
    maxQuantity,
    quantity,
    unitPrice,
    total,
    creditsAfter: credits + sign * total,
    holdAfter: row.owned - sign * quantity,
    blockedReason: blockedReason(mode, unitPrice, maxQuantity, total),
  };
}
