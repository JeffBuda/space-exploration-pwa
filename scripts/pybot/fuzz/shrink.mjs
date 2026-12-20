// Minimises a failing program line by line (S2-7): Zeller's delta debugging over the list of lines. The judge is
// `failsMany`, which takes a batch of candidate sources and says which still fail; a candidate that no longer parses or
// no longer passes Check fails differently, so it is never kept. Each round tests every complement in one batch and keeps
// the first that fails, the same choice a one-at-a-time loop makes, so a batch costs one CPython start, not one per line.
// Returns the source unchanged when it does not fail to begin with.

/** Splits `lines` into `parts` nearly equal runs, in order. */
function chunksOf(lines, parts) {
  const size = Math.ceil(lines.length / parts);
  return Array.from({ length: parts }, (_, index) =>
    lines.slice(index * size, (index + 1) * size)
  ).filter((chunk) => chunk.length > 0);
}

/**
 * @param {string} source
 * @param {(candidates: string[]) => boolean[]} failsMany which candidate sources still fail, in order
 * @param {{ maxCandidates?: number }} [options] a budget on candidates tested, across all rounds
 */
export function shrinkSource(source, failsMany, { maxCandidates = 2000 } = {}) {
  let budget = maxCandidates;
  const testBatch = (candidates) => {
    const batch = candidates.slice(0, Math.max(budget, 0));
    budget -= batch.length;
    return failsMany(batch.map((lines) => lines.join('\n')));
  };
  const original = source.split('\n');
  if (!testBatch([original])[0]) return source;

  let current = original;
  let parts = 2;
  while (current.length >= 2) {
    const chunks = chunksOf(current, parts);
    const complements = chunks
      .map((_, skip) => chunks.filter((__, index) => index !== skip).flat())
      .filter((candidate) => candidate.length > 0);
    const verdicts = complements.length > 0 ? testBatch(complements) : [];
    const keptAt = verdicts.indexOf(true);
    if (keptAt >= 0) {
      current = complements[keptAt];
      parts = Math.max(parts - 1, 2);
    } else if (parts >= current.length) {
      break;
    } else {
      parts = Math.min(parts * 2, current.length);
    }
  }
  return current.join('\n');
}
