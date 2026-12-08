/**
 * View-model helpers for the Spaceport Market list: the rows (unmanned probes first, then
 * every element) and how many units one Buy / Sell tap trades. Pure functions.
 */
import type { ProbeTierId } from '@/engine/probe.types';
import type { PortMarket } from '@/lib/market';
import { PROBE_SPECS, PROBE_TIER_IDS, type ProbeInventory } from '@/lib/probeView';

/** Units per tap offered by the quantity picker; `max` means "as many as possible". */
export type TradeQuantityPreset = '1' | '5' | '10' | 'max';

export const TRADE_QUANTITY_OPTIONS: readonly { value: TradeQuantityPreset; label: string }[] = [
  { value: '1', label: '1' },
  { value: '5', label: '5' },
  { value: '10', label: '10' },
  { value: 'max', label: 'Max' },
];

interface MarketRowBase {
  readonly id: string;
  readonly name: string;
  readonly abbreviation: string;
  readonly rarity: string;
  /** Port bid; `null` when the port does not buy it (probes cannot be sold back). */
  readonly bid: number | null;
  readonly ask: number;
  readonly owned: number;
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
const PROBE_ABBREVIATIONS: Readonly<Record<ProbeTierId, string>> = { recon: 'RCN', survey: 'SVY' };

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
  }));
}

function elementRows(
  market: PortMarket,
  cargoHold: readonly { symbol: string; quantity: number }[]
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
  }));
}

/** Probe rows (when the port sells them) followed by one row per element in the market. */
export function buildMarketRows(
  market: PortMarket,
  cargoHold: readonly { symbol: string; quantity: number }[] = [],
  probeOwned?: ProbeInventory
): MarketRow[] {
  return [...(probeOwned ? probeRows(probeOwned) : []), ...elementRows(market, cargoHold)];
}

/** Units one Buy tap buys: the preset, or everything the credits cover for `max`. */
export function buyQuantity(preset: TradeQuantityPreset, credits: number, ask: number): number {
  if (preset === 'max') return ask > 0 ? Math.floor(credits / ask) : 0;
  return Number(preset);
}

/** Units one Sell tap sells: the preset, or the whole hold for `max`. */
export function sellQuantity(preset: TradeQuantityPreset, owned: number): number {
  return preset === 'max' ? owned : Number(preset);
}

export function canBuyRow(row: MarketRow, credits: number, quantity: number): boolean {
  return quantity >= 1 && credits >= row.ask * quantity;
}

export function canSellRow(row: MarketRow, quantity: number): boolean {
  return row.bid !== null && quantity >= 1 && row.owned >= quantity;
}
