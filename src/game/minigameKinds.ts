/** The kinds of the games this build ships, for validating a save. */
import { MINIGAME_DEFS } from '@/minigames';

export const MINIGAME_KINDS: ReadonlySet<string> = new Set(Object.keys(MINIGAME_DEFS));
