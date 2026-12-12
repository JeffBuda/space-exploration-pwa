/** The oracle: flips every bay of the first target elements, one at a time, inside the input rate. */
import { MINIGAME } from '@/engine/constants';
import type { CargoSnagConfig, CargoSnagInput } from './types';

interface CargoSnagPlannedInput {
  readonly step: number;
  readonly input: CargoSnagInput;
}

function baysOf(config: CargoSnagConfig, elementIndex: number): number[] {
  return config.tiles.flatMap((tile, bay) =>
    tile.kind === 'ELEMENT' && tile.elementIndex === elementIndex ? [bay] : []
  );
}

export function solveCargoSnag(config: CargoSnagConfig): readonly CargoSnagPlannedInput[] {
  const spacingSteps = Math.ceil(MINIGAME.STEPS_PER_SECOND / MINIGAME.MAX_INPUTS_PER_SECOND);
  const bays = Array.from({ length: config.targetTriplets }, (_, elementIndex) =>
    baysOf(config, elementIndex)
  ).flat();
  return bays.map((bay, n) => ({ step: n * spacingSteps, input: { kind: 'FLIP', bay } }));
}
