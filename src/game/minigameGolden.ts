/** The golden hash of each game this build ships; the e2e determinism probe bundles this file. */
import { MINIGAME_DEFS } from '@/minigames';
import { gameGolden } from '@/lib/minigameGolden';

export const minigameGoldens = (): Record<string, string> =>
  Object.fromEntries(
    Object.values(MINIGAME_DEFS).map((binding) => [binding.kind, gameGolden(binding)])
  );
