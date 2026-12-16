import { describe, expect, it } from 'vitest';
import { resolveParams } from '@/engine/minigames/params';
import { CARGO_SNAG, CARGO_SNAG_ELEMENTS } from './constants';
import { cargoSnagConfigFor } from './config';
import { CARGO_SNAG_PARAMS } from './params';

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

  it('hides only elements the course port lists', () => {
    const listed = CARGO_SNAG_ELEMENTS.slice(0, CARGO_SNAG.ELEMENT_COUNT + 2).map(
      (el) => el.symbol
    );
    const atPort = cargoSnagConfigFor('port-pool-check', undefined, {
      portId: 'sol',
      listedSymbols: listed.join(','),
    });
    expect(atPort.elements.every((element) => listed.includes(element.symbol))).toBe(true);
    expect(atPort.elements).toHaveLength(CARGO_SNAG.ELEMENT_COUNT);
    expect(atPort.tiles).toHaveLength(CARGO_SNAG.CARD_COUNT);
  });

  it('falls back to the full pool when the port lists too few of its elements', () => {
    const thin = cargoSnagConfigFor('thin-port', undefined, { portId: 'sol', listedSymbols: 'H' });
    expect(thin).toEqual(cargoSnagConfigFor('thin-port'));
  });

  it('a course without a listing hides the same full pool as a courseless run', () => {
    expect(cargoSnagConfigFor('port-pool-check', undefined, { portId: 'sol' })).toEqual(
      cargoSnagConfigFor('port-pool-check')
    );
  });

  it('keeps a full layout for an unknown port id', () => {
    const config = cargoSnagConfigFor('nowhere-port', undefined, { portId: 'no-such-port' });
    expect(config.elements).toHaveLength(CARGO_SNAG.ELEMENT_COUNT);
    expect(config.tiles).toHaveLength(CARGO_SNAG.CARD_COUNT);
    expect(config).toEqual(cargoSnagConfigFor('nowhere-port'));
  });

  it('starts from the spec defaults when no params are given', () => {
    expect(cargoSnagConfigFor('defaults')).toEqual(
      cargoSnagConfigFor('defaults', resolveParams(CARGO_SNAG_PARAMS))
    );
  });
});
