/** The Debug tab's view of every game's tunable parameters, built from the defs. */
import type { MinigameTuning, Params } from '@/engine/minigames/minigame.types';
import { resolveParams } from '@/engine/minigames/params';
import { MINIGAME_DEFS } from '@/minigames';
import type { MinigameDebugGame } from '@/lib/minigameDebug.types';
import { presentationOf } from './minigamePresentation';

const hasOverrides = (overrides: Params | undefined): boolean =>
  overrides !== undefined && Object.keys(overrides).length > 0;

/** One section per game that has parameters, under the overrides in `tuning`. */
export function minigameDebugGames(tuning: MinigameTuning): readonly MinigameDebugGame[] {
  return Object.values(MINIGAME_DEFS)
    .filter((binding) => binding.params.length > 0)
    .map((binding) => {
      const overrides = tuning[binding.kind];
      const values = resolveParams(binding.params, overrides);
      return {
        kind: binding.kind,
        title: presentationOf(binding.kind)?.title ?? binding.kind,
        tuned: hasOverrides(overrides),
        params: binding.params.map((spec) => ({
          id: spec.id,
          label: spec.label,
          unit: spec.unit,
          min: spec.min,
          max: spec.max,
          default: spec.default,
          value: values[spec.id] ?? spec.default,
          effect: spec.effect,
        })),
      };
    });
}
