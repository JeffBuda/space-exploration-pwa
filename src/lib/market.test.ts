import { describe, it, expect } from 'vitest';
import { getPortMarket, type PortPrice } from './market';
import { ELEMENTS } from './elements';

describe('getPortMarket', () => {
  it('returns deterministic prices for the same system id', () => {
    const a = getPortMarket('sol');
    const b = getPortMarket('sol');
    expect(a.prices).toEqual(b.prices);
    expect(a.systemId).toBe('sol');
  });

  it('differs across system ids (not all ports identical)', () => {
    const sol = getPortMarket('sol');
    const proxima = getPortMarket('proxima');
    let differs = false;
    for (const el of ELEMENTS) {
      if (sol.prices[el.symbol].bid !== proxima.prices[el.symbol].bid) {
        differs = true;
        break;
      }
    }
    expect(differs).toBe(true);
  });

  it('covers every element with whole-integer CR prices', () => {
    const market = getPortMarket('sol');
    expect(Object.keys(market.prices)).toHaveLength(ELEMENTS.length);
    for (const el of ELEMENTS) {
      const price = market.prices[el.symbol];
      expect(price.symbol).toBe(el.symbol);
      expect(price.atomicNumber).toBe(el.atomicNumber);
      expect(Number.isInteger(price.bid)).toBe(true);
      expect(Number.isInteger(price.ask)).toBe(true);
      expect(price.bid).toBeGreaterThan(0);
      expect(price.ask).toBeGreaterThan(0);
    }
  });

  it('keeps bid within [0.70x, 1.40x] base value', () => {
    const market = getPortMarket('sol');
    for (const el of ELEMENTS) {
      const price: PortPrice = market.prices[el.symbol];
      const base = el.baselineValue;
      expect(price.bid).toBeGreaterThanOrEqual(Math.floor(base * 0.70));
      expect(price.bid).toBeLessThanOrEqual(Math.ceil(base * 1.40));
    }
  });

  it('keeps ask within [1.10x, 1.80x] base value', () => {
    const market = getPortMarket('sol');
    for (const el of ELEMENTS) {
      const price: PortPrice = market.prices[el.symbol];
      const base = el.baselineValue;
      expect(price.ask).toBeGreaterThanOrEqual(Math.floor(base * 1.10));
      expect(price.ask).toBeLessThanOrEqual(Math.ceil(base * 1.80));
    }
  });

  it('guarantees ask strictly greater than bid at every port', () => {
    for (const systemId of ['sol', 'proxima', 'epsilon', 'tauceti', 'cygnus']) {
      const market = getPortMarket(systemId);
      for (const el of ELEMENTS) {
        const price = market.prices[el.symbol];
        expect(price.ask).toBeGreaterThan(price.bid);
      }
    }
  });
});
