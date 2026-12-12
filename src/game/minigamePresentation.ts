/** What the player reads about each game, from its def, for the layers that may not import a def. */
import { lookup } from '@/lib/records';
import type { MinigameLogText, MinigamePresentation } from '@/engine/minigames/outcome.types';
import { MINIGAME_DEFS } from '@/minigames';

/** The presentation of the game of `kind`, or undefined for a kind with none. */
export function presentationOf(kind: string): MinigamePresentation | undefined {
  return lookup(MINIGAME_DEFS, kind)?.presentation;
}

/** The Log lines of the game of `kind`, for the Log tab. */
export const minigameLogOf = (kind: string): MinigameLogText | undefined =>
  presentationOf(kind)?.log;
