import { describe, expect, it } from 'vitest';
import { MINIGAME } from '@/engine/constants';
import { cargoSnagConfigFor } from './config';
import { solveCargoSnag } from './solve';

describe('Cargo Snag oracle', () => {
  it('flips every bay of the target elements, in order, inside the input rate', () => {
    const config = cargoSnagConfigFor('oracle-check', { targetTriplets: 2 });
    const plan = solveCargoSnag(config);
    const spacing = Math.ceil(MINIGAME.STEPS_PER_SECOND / MINIGAME.MAX_INPUTS_PER_SECOND);

    expect(plan).toHaveLength(6);
    expect(plan.map((planned) => planned.step)).toEqual([0, 1, 2, 3, 4, 5].map((n) => n * spacing));
    const elementsOpened = plan.map(({ input }) => {
      const tile = input.kind === 'FLIP' ? config.tiles[input.bay] : undefined;
      return tile?.kind === 'ELEMENT' ? tile.elementIndex : -1;
    });
    expect(elementsOpened).toEqual([0, 0, 0, 1, 1, 1]);
  });
});
