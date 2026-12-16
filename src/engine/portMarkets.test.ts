import { describe, expect, it } from 'vitest';
import { ELEMENTS } from '@/lib/elements';
import { generatePortMarkets, marketAt, PORT_LISTING_MIN } from './portMarkets';
import type { PortListings, PortMarket } from './portMarket.types';
import { generateUniverseFromSeed } from './universeGenerator';

const SEEDS = [
  'sol-prime-001',
  'alpha-7',
  'frontier-42',
  'nebula-9',
  'deep-run-2026',
  'codex-x',
  'ion-3',
  'lattice-11',
];

/**
 * Coverage may top up a universe with few Spaceports, so one port can list more than its base
 * subset. No port ever lists half the table or more.
 */
const LISTING_CEILING = Math.floor(ELEMENTS.length / 2);

const listingsFor = (seed: string): PortListings =>
  generatePortMarkets(generateUniverseFromSeed(seed));
const portsFor = (seed: string): PortMarket[] => {
  const listings = listingsFor(seed);
  return Object.keys(listings).map((systemId) => marketAt(listings, systemId));
};
const listedSymbols = (market: PortMarket): string[] => Object.keys(market.prices);

describe('generatePortMarkets', () => {
  it('is deterministic: the same seed produces identical listings', () => {
    expect(listingsFor('alpha-7')).toEqual(listingsFor('alpha-7'));
  });

  it('differs across seeds', () => {
    expect(JSON.stringify(listingsFor('alpha-7'))).not.toBe(JSON.stringify(listingsFor('ion-3')));
  });

  it('gives a market to every Spaceport in the universe and no other system', () => {
    for (const seed of SEEDS) {
      const universe = generateUniverseFromSeed(seed);
      const ports = Object.values(universe.universeNodes)
        .filter((node) => node.hasSpaceport)
        .map((node) => node.id)
        .sort();
      expect(Object.keys(generatePortMarkets(universe)).sort()).toEqual(ports);
    }
  });

  it('stores only the bid and ask for each listing', () => {
    for (const book of Object.values(listingsFor('alpha-7'))) {
      for (const quote of Object.values(book)) {
        expect(Object.keys(quote).sort()).toEqual(['ask', 'bid']);
      }
    }
  });

  it('lists a bounded subset at every port, never half the table or more', () => {
    for (const seed of SEEDS) {
      for (const market of portsFor(seed)) {
        const count = listedSymbols(market).length;
        expect(count).toBeGreaterThanOrEqual(PORT_LISTING_MIN);
        expect(count).toBeLessThanOrEqual(LISTING_CEILING);
      }
    }
  });

  it('gives every Spaceport a different subset of elements', () => {
    for (const seed of SEEDS) {
      const subsets = portsFor(seed).map((market) => listedSymbols(market).join(','));
      expect(new Set(subsets).size).toBe(subsets.length);
    }
  });

  it('prices a shared element differently at ports that both list it', () => {
    const markets = portsFor('alpha-7');
    const shared = ELEMENTS.find(
      (element) => markets.filter((market) => element.symbol in market.prices).length >= 2
    );
    if (!shared) throw new Error('expected an element listed at two Spaceports');
    const bids = new Set(
      markets.flatMap((market) =>
        shared.symbol in market.prices ? [market.prices[shared.symbol].bid] : []
      )
    );
    expect(bids.size).toBeGreaterThan(1);
  });

  it('lists every element 1–118 at at least one Spaceport, for every seed', () => {
    for (const seed of SEEDS) {
      const listed = new Set(portsFor(seed).flatMap(listedSymbols));
      const missing = ELEMENTS.filter((element) => !listed.has(element.symbol));
      expect(missing.map((element) => element.symbol)).toEqual([]);
    }
  });

  it('prices every listing in whole Credits, with ask strictly above bid and inside the demand and supply bands', () => {
    for (const seed of SEEDS) {
      for (const market of portsFor(seed)) {
        for (const price of Object.values(market.prices)) {
          const base = price.baselineValue;
          expect(Number.isInteger(price.bid) && price.bid > 0).toBe(true);
          expect(Number.isInteger(price.ask)).toBe(true);
          expect(price.ask).toBeGreaterThan(price.bid);
          expect(price.bid).toBeGreaterThanOrEqual(Math.floor(base * 0.7));
          expect(price.bid).toBeLessThanOrEqual(Math.ceil(base * 1.4));
          expect(price.ask).toBeGreaterThanOrEqual(Math.floor(base * 1.1));
          expect(price.ask).toBeLessThanOrEqual(Math.ceil(base * 1.8));
        }
      }
    }
  });

  it('lists prices in atomic-number order', () => {
    for (const market of portsFor('frontier-42')) {
      const atomicNumbers = Object.values(market.prices).map((price) => price.atomicNumber);
      expect(atomicNumbers).toEqual([...atomicNumbers].sort((a, b) => a - b));
    }
  });

  it('gives no market to a universe without Spaceports', () => {
    const universe = generateUniverseFromSeed('alpha-7');
    const noPorts = Object.fromEntries(
      Object.entries(universe.universeNodes).map(([id, node]) => [
        id,
        { ...node, hasSpaceport: false },
      ])
    );
    expect(generatePortMarkets({ originalSeed: 'alpha-7', universeNodes: noPorts })).toEqual({});
  });
});

describe('marketAt', () => {
  it('joins the element data onto a Spaceport listing', () => {
    const listings = listingsFor('alpha-7');
    const [systemId] = Object.keys(listings);
    const market = marketAt(listings, systemId);
    expect(market.systemId).toBe(systemId);
    for (const [symbol, price] of Object.entries(market.prices)) {
      expect(price.symbol).toBe(symbol);
      expect(price.bid).toBe(listings[systemId][symbol].bid);
      expect(price.ask).toBe(listings[systemId][symbol].ask);
    }
  });

  it('lists nothing at a system without a Spaceport', () => {
    const listings = listingsFor('alpha-7');
    expect(marketAt(listings, 'not-a-system')).toEqual({ systemId: 'not-a-system', prices: {} });
  });
});
