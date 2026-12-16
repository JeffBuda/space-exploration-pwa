import { describe, it, expect } from 'vitest';
import { generateUniverseFromSeed } from '@/engine/universeGenerator';
import { buildCopilotState } from '@/test/copilotFixture';
import { getPortMarket, getPortsTrading, type MarketWorld, type PortMarket } from './market';
import { ELEMENTS } from './elements';
import { MAX_PORT_ELEMENTS, MIN_PORT_ELEMENTS } from './marketSubsets';

const SEEDS = ['sol-prime-001', 'market-a', 'market-b', 'properties-seed-2026', 'zzz', 'x1'];

function portIds(world: MarketWorld): string[] {
  return Object.values(world.universeNodes)
    .filter((node) => node.hasSpaceport)
    .map((node) => node.id)
    .sort();
}

function marketsOf(world: MarketWorld): PortMarket[] {
  return portIds(world).map((id) => getPortMarket(world, id));
}

describe('getPortMarket', () => {
  it('is deterministic from the seed and port id', () => {
    for (const seed of SEEDS) {
      expect(marketsOf(generateUniverseFromSeed(seed))).toEqual(
        marketsOf(generateUniverseFromSeed(seed))
      );
    }
  });

  it('differs between seeds', () => {
    const a = getPortMarket(generateUniverseFromSeed('market-a'), 'sol');
    const b = getPortMarket(generateUniverseFromSeed('market-b'), 'sol');
    expect(a.prices).not.toEqual(b.prices);
  });

  it('quotes nothing at a system without a spaceport or an unknown id', () => {
    const world = generateUniverseFromSeed('market-a');
    const portless = Object.values(world.universeNodes).find((node) => !node.hasSpaceport);
    expect(portless).toBeDefined();
    expect(getPortMarket(world, portless?.id ?? '').prices).toEqual({});
    expect(getPortMarket(world, 'no-such-system')).toEqual({
      systemId: 'no-such-system',
      prices: {},
    });
  });

  it('lists every element at a lone-port universe, the only way to cover all 118', () => {
    const market = getPortMarket(buildCopilotState(), 'sol');
    expect(Object.keys(market.prices)).toHaveLength(ELEMENTS.length);
  });
});

describe('subset markets', () => {
  it('lists a bounded subset per port and never the whole table', () => {
    for (const seed of SEEDS) {
      const world = generateUniverseFromSeed(seed);
      const cap = Math.max(
        MAX_PORT_ELEMENTS,
        Math.ceil(ELEMENTS.length / portIds(world).length) + 4
      );
      for (const market of marketsOf(world)) {
        const size = Object.keys(market.prices).length;
        expect(size).toBeGreaterThanOrEqual(MIN_PORT_ELEMENTS);
        expect(size).toBeLessThanOrEqual(cap);
        expect(size).toBeLessThan(ELEMENTS.length);
      }
    }
  });

  it('gives ports different subsets and different prices for shared elements', () => {
    const world = generateUniverseFromSeed('sol-prime-001');
    const [first, second] = marketsOf(world);
    expect(Object.keys(first.prices).sort()).not.toEqual(Object.keys(second.prices).sort());
    const shared = Object.keys(first.prices).filter((symbol) => symbol in second.prices);
    expect(shared.length).toBeGreaterThan(0);
    const priced = (market: PortMarket) =>
      shared.map((s) => [market.prices[s].bid, market.prices[s].ask]);
    expect(priced(first)).not.toEqual(priced(second));
  });

  it('always stocks every common staple at the starter hub', () => {
    for (const seed of SEEDS) {
      const { prices } = getPortMarket(generateUniverseFromSeed(seed), 'sol');
      for (const element of ELEMENTS.filter((el) => el.rarity === 'common')) {
        expect(prices).toHaveProperty(element.symbol);
      }
    }
  });

  it('indexes the ports that trade an element', () => {
    const world = generateUniverseFromSeed('sol-prime-001');
    const carriers = getPortsTrading(world, 'Fe');
    expect(carriers).toContain('sol');
    expect(carriers.every((id) => 'Fe' in getPortMarket(world, id).prices)).toBe(true);
    expect(getPortsTrading(world, 'Zz')).toEqual([]);
  });
});

describe('118-element coverage', () => {
  it('lists every element 1..118 with valid integer prices at 1+ port of every universe', () => {
    for (const seed of SEEDS) {
      const world = generateUniverseFromSeed(seed);
      const seen = new Map<number, number>();
      for (const market of marketsOf(world)) {
        for (const price of Object.values(market.prices)) {
          expect(Number.isInteger(price.bid)).toBe(true);
          expect(Number.isInteger(price.ask)).toBe(true);
          expect(price.bid).toBeGreaterThan(0);
          expect(price.ask).toBeGreaterThan(price.bid);
          seen.set(price.atomicNumber, (seen.get(price.atomicNumber) ?? 0) + 1);
        }
      }
      for (let atomicNumber = 1; atomicNumber <= 118; atomicNumber++) {
        expect(seen.get(atomicNumber), `${seed}: element ${atomicNumber}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('pricing bands', () => {
  it('keeps bid within [0.70x, 1.40x] and ask within [1.10x, 1.80x] of base value', () => {
    for (const seed of SEEDS) {
      for (const market of marketsOf(generateUniverseFromSeed(seed))) {
        for (const price of Object.values(market.prices)) {
          const base = price.baselineValue;
          expect(price.bid).toBeGreaterThanOrEqual(Math.floor(base * 0.7));
          expect(price.bid).toBeLessThanOrEqual(Math.ceil(base * 1.4));
          expect(price.ask).toBeGreaterThanOrEqual(Math.floor(base * 1.1));
          expect(price.ask).toBeLessThanOrEqual(Math.ceil(base * 1.8));
        }
      }
    }
  });

  it('pays better bids where demand is strong: bids vary across ports for the same element', () => {
    const world = generateUniverseFromSeed('sol-prime-001');
    const markets = marketsOf(world);
    const bids = markets.flatMap((market) => (market.prices.Fe ? [market.prices.Fe.bid] : []));
    expect(bids.length).toBeGreaterThan(1);
    expect(new Set(bids).size).toBeGreaterThan(1);
  });
});
