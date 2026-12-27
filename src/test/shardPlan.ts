import { lookup } from '../lib/records.ts';

/** Measured seconds per test file; files absent from `files` weigh `defaultSeconds`. */
export interface ShardTimings {
  readonly defaultSeconds: number;
  readonly files: Readonly<Record<string, number>>;
}

export function weightOf(timings: ShardTimings, path: string): number {
  return lookup(timings.files, path) ?? timings.defaultSeconds;
}

/**
 * Greedy longest-first packing: heaviest file first, each to the shard with the least work so far.
 * The result depends only on the paths and weights, so every CI shard computes the same split.
 */
export function planShards(
  paths: readonly string[],
  timings: ShardTimings,
  count: number
): readonly (readonly string[])[] {
  if (count < 1) return [];
  const shards: { load: number; paths: string[] }[] = Array.from({ length: count }, () => ({
    load: 0,
    paths: [],
  }));
  const heaviestFirst = paths
    .map((path) => ({ path, weight: weightOf(timings, path) }))
    .sort((a, b) => b.weight - a.weight || a.path.localeCompare(b.path));
  for (const { path, weight } of heaviestFirst) {
    const lightest = shards.reduce(
      (least, shard) => (shard.load < least.load ? shard : least),
      shards[0]
    );
    lightest.load += weight;
    lightest.paths.push(path);
  }
  return shards.map((shard) => shard.paths);
}

/** `moduleId` relative to the project root, with forward slashes (the keys of `ShardTimings.files`). */
export function relativeSpecPath(root: string, moduleId: string): string {
  const slash = (value: string) => value.replace(/\\/g, '/');
  const prefix = `${slash(root).replace(/\/$/, '')}/`;
  const id = slash(moduleId);
  return id.startsWith(prefix) ? id.slice(prefix.length) : id;
}
