import { describe, expect, it } from 'vitest';
import type { PortMarket } from '@/lib/market';
import {
  buildMarketRows,
  buyQuantity,
  canBuyRow,
  canSellRow,
  sellQuantity,
  TRADE_QUANTITY_OPTIONS,
} from './marketRows';

const MARKET: PortMarket = {
  systemId: 's',
  prices: {
    Fe: {
      symbol: 'Fe',
      name: 'Iron',
      atomicNumber: 26,
      rarity: 'common',
      extractionDuration: 1,
      baselineValue: 10,
      bid: 10,
      ask: 15,
    },
  },
};

describe('buildMarketRows', () => {
  it('lists probes first (when sold), then the elements with their held counts', () => {
    const rows = buildMarketRows(MARKET, [{ symbol: 'Fe', quantity: 7 }], { recon: 2, survey: 0 });
    expect(rows.map((row) => row.id)).toEqual(['probe-recon', 'probe-survey', 'Fe']);
    expect(rows[0]).toMatchObject({
      kind: 'probe',
      tierId: 'recon',
      name: 'Recon Probe',
      abbreviation: 'RCN',
      bid: null,
      ask: 45,
      owned: 2,
    });
    expect(rows[2]).toMatchObject({ kind: 'element', symbol: 'Fe', bid: 10, ask: 15, owned: 7 });
  });

  it('defaults to an empty hold and no probes', () => {
    const rows = buildMarketRows(MARKET);
    expect(rows).toHaveLength(1);
    expect(rows[0].owned).toBe(0);
  });
});

describe('trade quantities', () => {
  it('offers 1, 5, 10 and Max', () => {
    expect(TRADE_QUANTITY_OPTIONS.map((option) => option.label)).toEqual(['1', '5', '10', 'Max']);
  });

  it('buys the preset, or everything the credits cover for max', () => {
    expect(buyQuantity('5', 100, 15)).toBe(5);
    expect(buyQuantity('max', 100, 15)).toBe(6);
    expect(buyQuantity('max', 10, 15)).toBe(0);
    expect(buyQuantity('max', 100, 0)).toBe(0);
  });

  it('sells the preset, or the whole hold for max', () => {
    expect(sellQuantity('10', 3)).toBe(10);
    expect(sellQuantity('max', 3)).toBe(3);
  });

  it('gates Buy on credits and Sell on holdings and a bid', () => {
    const [probe, , fe] = buildMarketRows(MARKET, [{ symbol: 'Fe', quantity: 2 }], {
      recon: 5,
      survey: 0,
    });
    expect(canBuyRow(fe, 30, 2)).toBe(true);
    expect(canBuyRow(fe, 29, 2)).toBe(false);
    expect(canBuyRow(fe, 100, 0)).toBe(false);
    expect(canSellRow(fe, 2)).toBe(true);
    expect(canSellRow(fe, 3)).toBe(false);
    expect(canSellRow(probe, 1)).toBe(false);
  });
});
