import { BaseSequencer, type TestSpecification } from 'vitest/node';
import timings from './shardTimings.json' with { type: 'json' };
import { planShards, relativeSpecPath } from './shardPlan.ts';

/**
 * Vitest's own `--shard=i/n` splits by a hash of the file path, so a few slow files can land in one
 * shard. This sequencer splits by the measured seconds in `shardTimings.json` instead; regenerate
 * that file with `scripts/ci/updateShardTimings.mjs`.
 */
export class TimingShardSequencer extends BaseSequencer {
  override shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { root, shard } = this.ctx.config;
    if (!shard) return Promise.resolve(files);
    const byPath = new Map<string, TestSpecification[]>();
    for (const spec of files) {
      const path = relativeSpecPath(root, spec.moduleId);
      byPath.set(path, [...(byPath.get(path) ?? []), spec]);
    }
    const mine = planShards([...byPath.keys()], timings, shard.count)[shard.index - 1] ?? [];
    return Promise.resolve(mine.flatMap((path) => byPath.get(path) ?? []));
  }
}
