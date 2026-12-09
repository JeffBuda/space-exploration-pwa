/** The golden hash of the games this build ships; the e2e determinism probe bundles this file. */
import { MINIGAME_DEFS } from '@/minigames';
import { minigameGolden as goldenOf } from '@/lib/minigameGolden';

export const minigameGolden = (): string => goldenOf(Object.values(MINIGAME_DEFS));
