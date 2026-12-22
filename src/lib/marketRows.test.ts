import { describe, expect, it } from 'vitest';
import type { PortMarket, PortPrice } from '@/engine/portMarket.types';
import {
  MARKET_FILTER_OPTIONS,
  buildMarketRows,
  filterMarketRows,
  isCheapAsk,
  neededContractSymbols,
  parseMarketFilter,
  quoteTrade,
  untradedHoldings,
  type MarketRow,
} from './marketRows';

const price = (
  symbol: string,
  name: string,
  atomicNumber: number,
  rarity: PortPrice['rarity'],
  baselineValue: number,
  bid: number,
  ask: number
): PortPrice => ({
  symbol,
  name,
  atomicNumber,
  rarity,
  extractionDuration: 1,
  baselineValue,
  bid,
  ask,
});

const MARKET: PortMarket = {
  systemId: 's',
  prices: {
    Fe: price('Fe', 'Iron', 26, 'common', 10, 10, 15),
    Au: price('Au', 'Gold', 79, 'epic', 100, 70, 180),
    He: price('He', 'Helium', 2, 'uncommon', 0, 1, 2),
  },
};

const rows = (): MarketRow[] =>
  buildMarketRows(
    MARKET,
    [{ symbol: 'Fe', quantity: 7 }],
    { recon_mk1: 2, recon_mk2: 0, recon_mk3: 0 },
    {
      discoveredIds: [26],
      neededSymbols: new Set(['Au']),
    }
  );
const byId = (id: string): MarketRow => {
  const found = rows().find((row) => row.id === id);
  if (!found) throw new Error(`no row ${id}`);
  return found;
};

describe('buildMarketRows', () => {
  it('lists probes first (when sold), then the elements with their held counts', () => {
    expect(rows().map((row) => row.id)).toEqual([
      'probe-recon_mk1',
      'probe-recon_mk2',
      'probe-recon_mk3',
      'Fe',
      'Au',
      'He',
    ]);
    expect(byId('probe-recon_mk1')).toMatchObject({
      kind: 'probe',
      tierId: 'recon_mk1',
      name: 'Recon Probe Mk I',
      abbreviation: 'MK1',
      bid: null,
      ask: 45,
      owned: 2,
      askVsAveragePct: null,
      isNewForCodex: false,
      neededForContract: false,
    });
    expect(byId('Fe')).toMatchObject({ kind: 'element', symbol: 'Fe', bid: 10, ask: 15, owned: 7 });
  });

  it('prices each element against its baseline and flags Codex and contract needs', () => {
    expect(byId('Fe')).toMatchObject({
      askVsAveragePct: 50,
      bidVsAveragePct: 0,
      isNewForCodex: false,
      neededForContract: false,
    });
    expect(byId('Au')).toMatchObject({
      askVsAveragePct: 80,
      bidVsAveragePct: -30,
      isNewForCodex: true,
      neededForContract: true,
    });
    expect(byId('He').askVsAveragePct).toBeNull();
  });

  it('defaults to an empty hold, no probes and nothing discovered', () => {
    const plain = buildMarketRows(MARKET);
    expect(plain).toHaveLength(3);
    expect(plain[0].owned).toBe(0);
    expect(plain[0].isNewForCodex).toBe(true);
  });
});

describe('untradedHoldings', () => {
  it('lists held elements this market does not quote, leaving out listed and empty holds', () => {
    expect(
      untradedHoldings(MARKET, [
        { symbol: 'Fe', quantity: 7 },
        { symbol: 'Pb', quantity: 4 },
        { symbol: 'Hg', quantity: 0 },
      ])
    ).toEqual([{ symbol: 'Pb', quantity: 4 }]);
  });

  it('is empty when every held element is listed here', () => {
    expect(untradedHoldings(MARKET, [{ symbol: 'Au', quantity: 1 }])).toEqual([]);
  });
});

describe('neededContractSymbols', () => {
  it('collects element orders and skips passenger contracts', () => {
    const needed = neededContractSymbols([
      { kind: 'element_supply', elementSymbol: 'Fe' },
      { kind: 'passenger', elementSymbol: undefined },
      { kind: 'element_supply', elementSymbol: undefined },
    ]);
    expect([...needed]).toEqual(['Fe']);
  });
});

describe('filterMarketRows', () => {
  it('offers All, In hold, ★ For Codex and Rare+', () => {
    expect(MARKET_FILTER_OPTIONS.map((option) => option.label)).toEqual([
      'All',
      'In hold',
      '★ For Codex',
      'Rare+',
    ]);
  });

  it('searches name and symbol in any case, ignoring surrounding spaces', () => {
    expect(filterMarketRows(rows(), ' IRON ', 'all').map((row) => row.id)).toEqual(['Fe']);
    expect(filterMarketRows(rows(), 'au', 'all').map((row) => row.id)).toEqual(['Au']);
  });

  it('keeps held rows for In hold, new elements for ★ For Codex, and epic+ for Rare+', () => {
    expect(filterMarketRows(rows(), '', 'hold').map((row) => row.id)).toEqual([
      'probe-recon_mk1',
      'Fe',
    ]);
    expect(filterMarketRows(rows(), '', 'codex').map((row) => row.id)).toEqual(['Au', 'He']);
    expect(filterMarketRows(rows(), '', 'rare').map((row) => row.id)).toEqual(['Au']);
  });
});

describe('parseMarketFilter', () => {
  it('accepts a known pill and falls back to All otherwise', () => {
    expect(parseMarketFilter('codex')).toBe('codex');
    expect(parseMarketFilter('')).toBe('all');
  });
});

describe('isCheapAsk', () => {
  it('is true in the cheap half of the range and false above it or for probes', () => {
    expect(isCheapAsk({ ...byId('Fe'), askVsAveragePct: 30 })).toBe(true);
    expect(isCheapAsk(byId('Fe'))).toBe(false);
    expect(isCheapAsk(byId('probe-recon_mk1'))).toBe(false);
  });
});

describe('quoteTrade', () => {
  it('prices a buy and shows what it leaves', () => {
    expect(quoteTrade(byId('Fe'), 'buy', 2, 100)).toMatchObject({
      maxQuantity: 6,
      quantity: 2,
      unitPrice: 15,
      total: 30,
      creditsAfter: 70,
      holdAfter: 9,
      blockedReason: null,
    });
  });

  it('clamps a buy to what the credits cover and never overspends', () => {
    const quote = quoteTrade(byId('Fe'), 'buy', 99, 40);
    expect(quote.quantity).toBe(2);
    expect(quote.creditsAfter).toBeGreaterThanOrEqual(0);
  });

  it('prices a sell against the bid and clamps to the hold', () => {
    expect(quoteTrade(byId('Fe'), 'sell', 50, 5)).toMatchObject({
      maxQuantity: 7,
      quantity: 7,
      unitPrice: 10,
      total: 70,
      creditsAfter: 75,
      holdAfter: 0,
      blockedReason: null,
    });
  });

  it('floors a fractional request and raises zero to one', () => {
    expect(quoteTrade(byId('Fe'), 'buy', 2.9, 100).quantity).toBe(2);
    expect(quoteTrade(byId('Fe'), 'buy', 0, 100).quantity).toBe(1);
  });

  it('explains why a trade is blocked', () => {
    expect(quoteTrade(byId('Fe'), 'buy', 1, 14)).toMatchObject({
      quantity: 0,
      total: 0,
      blockedReason: 'Not enough credits for one unit.',
    });
    expect(quoteTrade(byId('Au'), 'sell', 1, 100).blockedReason).toBe(
      'Nothing in your hold to sell.'
    );
    expect(quoteTrade(byId('probe-recon_mk1'), 'sell', 1, 100)).toMatchObject({
      maxQuantity: 0,
      unitPrice: null,
      blockedReason: 'The port does not buy this.',
    });
  });

  it('refuses a price that is not whole credits', () => {
    const fractional = { ...byId('Fe'), ask: 15.5 };
    expect(quoteTrade(fractional, 'buy', 2, 100).blockedReason).toBe(
      'Prices must be whole credits.'
    );
  });

  it('treats a free item as unaffordable to quantity rather than dividing by zero', () => {
    expect(quoteTrade({ ...byId('Fe'), ask: 0 }, 'buy', 1, 100).maxQuantity).toBe(0);
  });
});
