import { describe, expect, it } from 'vitest';
import { resolveParams } from '@/engine/minigames/params';
import type { PortMarket, PortPrice } from '@/lib/market';
import { CARGO_SNAG, CARGO_SNAG_ELEMENTS } from './constants';
import { cargoSnagConfigFor, courseForMarket } from './config';
import { CARGO_SNAG_PARAMS } from './params';

function marketListing(systemId: string, symbols: readonly string[]): PortMarket {
  const quote = (symbol: string): PortPrice => ({
    atomicNumber: 1,
    symbol,
    name: symbol,
    rarity: 'common',
    extractionDuration: 1,
    baselineValue: 10,
    bid: 8,
    ask: 12,
  });
  return { systemId, prices: Object.fromEntries(symbols.map((s) => [s, quote(s)])) };
}

describe('Cargo Snag layout', () => {
  it('is the same for the same key and params', () => {
    expect(cargoSnagConfigFor('sol-port-alpha')).toEqual(cargoSnagConfigFor('sol-port-alpha'));
  });

  it('hides the chosen elements three bays each, plus one Scanner Surge, in 25 bays', () => {
    const { elements, tiles } = cargoSnagConfigFor('layout-check');
    expect(elements).toHaveLength(CARGO_SNAG.ELEMENT_COUNT);
    expect(new Set(elements.map((el) => el.symbol)).size).toBe(CARGO_SNAG.ELEMENT_COUNT);
    expect(tiles).toHaveLength(CARGO_SNAG.CARD_COUNT);
    expect(tiles.filter((tile) => tile.kind === 'SURGE')).toHaveLength(1);
    elements.forEach((_, elementIndex) => {
      const bays = tiles.filter(
        (tile) => tile.kind === 'ELEMENT' && tile.elementIndex === elementIndex
      );
      expect(bays).toHaveLength(CARGO_SNAG.MATCH_REQUIRED);
    });
  });

  it('turns the scan window and the triplets into steps and a target from the params', () => {
    const config = cargoSnagConfigFor('params-check', { timeLimitSeconds: 30, targetTriplets: 3 });
    expect(config.windowSteps).toBe(30 * 60);
    expect(config.targetTriplets).toBe(3);
  });

  it('turns the element count and the surge and highlight tenths into the layout from the params', () => {
    const config = cargoSnagConfigFor('params-check', {
      elementCount: 5,
      surgeBonusTenths: 40,
      mismatchHighlightTenths: 5,
    });
    expect(config.elements).toHaveLength(5);
    expect(config.tiles).toHaveLength(5 * CARGO_SNAG.MATCH_REQUIRED + 1);
    expect(config.surgeBonusSteps).toBe(240);
    expect(config.mismatchHighlightSteps).toBe(30);
  });

  it('hides only elements the course port trades, and a courseless run hides the full pool', () => {
    const symbols = CARGO_SNAG_ELEMENTS.slice(0, CARGO_SNAG.ELEMENT_COUNT + 1).map((e) => e.symbol);
    const course = courseForMarket(marketListing('port-a', symbols));
    const atPort = cargoSnagConfigFor('port-pool-check', undefined, course);
    expect(course).toEqual({ portId: 'port-a', pool: symbols.join(',') });
    expect(atPort.elements.every((element) => symbols.includes(element.symbol))).toBe(true);
    expect(atPort.elements).toHaveLength(CARGO_SNAG.ELEMENT_COUNT);
    expect(atPort.tiles).toHaveLength(CARGO_SNAG.CARD_COUNT);
    expect(cargoSnagConfigFor('port-pool-check').elements).toHaveLength(CARGO_SNAG.ELEMENT_COUNT);
  });

  it('falls back to the full pool when the port trades too few pool elements', () => {
    const thin = courseForMarket(marketListing('thin-port', ['Fe', 'Zz']));
    expect(thin.pool).toBe('Fe');
    const config = cargoSnagConfigFor('thin-pool', undefined, thin);
    expect(config).toEqual(cargoSnagConfigFor('thin-pool'));
    expect(config.elements).toHaveLength(CARGO_SNAG.ELEMENT_COUNT);
  });

  it('keeps an unfiltered layout for an old course that only names the port', () => {
    const config = cargoSnagConfigFor('nowhere-port', undefined, { portId: 'no-such-port' });
    expect(config.elements).toHaveLength(CARGO_SNAG.ELEMENT_COUNT);
    expect(config).toEqual(cargoSnagConfigFor('nowhere-port'));
  });

  it('starts from the spec defaults when no params are given', () => {
    expect(cargoSnagConfigFor('defaults')).toEqual(
      cargoSnagConfigFor('defaults', resolveParams(CARGO_SNAG_PARAMS))
    );
  });
});
