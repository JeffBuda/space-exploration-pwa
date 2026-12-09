import type { StarNode } from '@/engine/mapTypes';

export type MapTagTone = 'codex' | 'port' | 'unscanned';

/** The one-line tag under a star's name on the Star Map. */
export interface MapNodeTag {
  readonly text: string;
  readonly tone: MapTagTone;
}

/** Symbols listed on a ★ tag before the rest are dropped to keep the line short. */
const MAX_TAG_SYMBOLS = 2;

/**
 * The tag for one star: a ★ Codex target lists the new symbols it may hold, otherwise a port
 * says PORT and a known-but-unscanned system says unscanned. The ship's own system has none.
 */
export function nodeTag(
  node: Pick<StarNode, 'hasSpaceport' | 'isFrontier'>,
  newSymbols: readonly string[],
  isCurrent: boolean
): MapNodeTag | null {
  if (newSymbols.length > 0) {
    return { text: `★ ${newSymbols.slice(0, MAX_TAG_SYMBOLS).join(' · ')}`, tone: 'codex' };
  }
  if (node.hasSpaceport) return { text: 'PORT', tone: 'port' };
  if (node.isFrontier && !isCurrent) return { text: 'unscanned', tone: 'unscanned' };
  return null;
}
