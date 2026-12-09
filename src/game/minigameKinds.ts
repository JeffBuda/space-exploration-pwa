/** The kinds of the games this build ships, for validating a save. */
import { MINIGAMES } from '@/engine/minigames/registry';

export const MINIGAME_KINDS: ReadonlySet<string> = new Set(Object.keys(MINIGAMES));
