import type { StarNode } from '@/engine/mapTypes';

export type MapTagTone = 'port' | 'unscanned';

/** The one-line tag under a star's name on the Star Map. */
export interface MapNodeTag {
  readonly text: string;
  readonly tone: MapTagTone;
}

/**
 * The tag for one star: a port says PORT and a known-but-unscanned system says unscanned.
 * The ship's own system has none.
 */
export function nodeTag(
  node: Pick<StarNode, 'hasSpaceport' | 'isFrontier'>,
  isCurrent: boolean
): MapNodeTag | null {
  if (node.hasSpaceport) return { text: 'PORT', tone: 'port' };
  if (node.isFrontier && !isCurrent) return { text: 'unscanned', tone: 'unscanned' };
  return null;
}
