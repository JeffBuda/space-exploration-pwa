import { describe, expect, it } from 'vitest';
import { resolveParams } from '@/engine/minigames/params';
import { CARGO_SNAG } from './constants';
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

  it('starts from the spec defaults when no params are given', () => {
    expect(cargoSnagConfigFor('defaults')).toEqual(
      cargoSnagConfigFor('defaults', resolveParams(CARGO_SNAG_PARAMS))
    );
  });
});
