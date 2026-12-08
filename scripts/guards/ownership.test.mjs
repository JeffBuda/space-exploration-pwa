import { describe, expect, it } from 'vitest';
import { filesOutsideOwnership, workstreamOfBranch } from './ownershipGate.mjs';

describe('workstreamOfBranch', () => {
  it('reads the number of a wN branch', () => {
    expect(workstreamOfBranch('w12/final')).toBe('12');
  });

  it('returns null for any other branch', () => {
    expect(workstreamOfBranch('main')).toBeNull();
    expect(workstreamOfBranch('feature/w2/x')).toBeNull();
  });
});

describe('filesOutsideOwnership', () => {
  const owns = ['src/playkit/**', 'scripts/**'];

  it('allows owned files and the always-allowed docs', () => {
    const changed = [
      'src/playkit/a.ts',
      'scripts/x.mjs',
      'docs/starbot/PLAN.md',
      'docs/CODEBASE_SNAPSHOT.md',
    ];
    expect(filesOutsideOwnership(changed, owns)).toEqual([]);
  });

  it('returns files that are not owned', () => {
    expect(filesOutsideOwnership(['src/engine/a.ts', 'src/playkit/a.ts'], owns)).toEqual([
      'src/engine/a.ts',
    ]);
  });

  it('rejects a must-not-touch file even when an owned glob matches it', () => {
    expect(filesOutsideOwnership(['scripts/secret.mjs'], owns, ['scripts/secret.mjs'])).toEqual([
      'scripts/secret.mjs',
    ]);
  });
});
