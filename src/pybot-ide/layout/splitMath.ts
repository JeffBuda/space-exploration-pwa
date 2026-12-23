/** The smallest share of a split a pane may be dragged down to. */
export const MIN_SHARE = 0.08;

const clamp = (value: number, low: number, high: number): number =>
  Math.min(Math.max(value, low), Math.max(low, high));

/** Turns relative weights into shares that add up to one. */
export function sharesOf(weights: readonly number[]): readonly number[] {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return total <= 0 ? weights.map(() => 1 / weights.length) : weights.map((w) => w / total);
}

/**
 * Moves the boundary after pane `handle` by `delta` (a share of the whole split). The two panes beside the
 * boundary trade space; every other pane keeps its share, and neither neighbour shrinks below `MIN_SHARE`.
 */
export function moveBoundary(
  shares: readonly number[],
  handle: number,
  delta: number
): readonly number[] {
  if (handle < 0 || handle + 1 >= shares.length) return shares;
  const before = shares[handle];
  const after = shares[handle + 1];
  const pair = before + after;
  const nextBefore = clamp(before + delta, MIN_SHARE, pair - MIN_SHARE);
  return shares.map((share, index) => {
    if (index === handle) return nextBefore;
    return index === handle + 1 ? pair - nextBefore : share;
  });
}
