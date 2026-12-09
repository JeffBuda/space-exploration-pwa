import { describe, expect, it } from 'vitest';
import { filesOutsideOwnership, handoffOfBranch } from './ownershipGate.mjs';

describe('handoffOfBranch', () => {
  it('maps a wN branch to its StarBot handoff', () => {
    expect(handoffOfBranch('w12/final')).toEqual({
      id: 'W12',
      file: 'docs/starbot/handoff/W12.md',
    });
  });

  it('maps an mg branch to its minigame handoff', () => {
    expect(handoffOfBranch('mg/a1-persistence-roundtrip')).toEqual({
      id: 'A1',
      file: 'docs/minigames/handoff/A1.md',
    });
    expect(handoffOfBranch('mg/c10-practice-mode')?.id).toBe('C10');
  });

  it('returns null for any other branch', () => {
    expect(handoffOfBranch('main')).toBeNull();
    expect(handoffOfBranch('feature/w2/x')).toBeNull();
    expect(handoffOfBranch('mg/no-id-here')).toBeNull();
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

  it('allows the minigame docs for any owner', () => {
    expect(filesOutsideOwnership(['docs/minigames/PLAN.md'], owns)).toEqual([]);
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
