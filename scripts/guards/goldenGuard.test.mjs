import { describe, expect, it } from 'vitest';
import { decisionRowAdded, goldenHashChanged, goldenProblems } from './goldenGuard.mjs';

const HASH_DIFF = [
  '@@ -14 +14 @@',
  "-export const MINIGAME_GOLDEN_HASH = '6ae573ad';",
  "+export const MINIGAME_GOLDEN_HASH = 'deadbeef';",
].join(String.fromCharCode(10));
const ROW_DIFF =
  '@@ -1 +1,2 @@\n+| D-050 | 2026-12-09 | Re-record the golden hash | The Lander got a new pad. |';

describe('goldenHashChanged', () => {
  it('sees a changed hash constant', () => {
    expect(goldenHashChanged(HASH_DIFF)).toBe(true);
  });

  it('ignores other edits to the file', () => {
    expect(goldenHashChanged('@@ -50 +50 @@\n-const KEY_COUNT = 40;\n+const KEY_COUNT = 41;')).toBe(
      false
    );
    expect(goldenHashChanged('')).toBe(false);
  });
});

describe('decisionRowAdded', () => {
  it('needs an added table row with a decision id', () => {
    expect(decisionRowAdded(ROW_DIFF)).toBe(true);
    expect(decisionRowAdded('+Some prose about D-050')).toBe(false);
    expect(decisionRowAdded('-| D-050 | removed |')).toBe(false);
  });
});

describe('goldenProblems', () => {
  it('fails a changed hash without a decision row', () => {
    expect(goldenProblems(HASH_DIFF, '')).toHaveLength(1);
  });

  it('passes a changed hash with a decision row, and a file without a hash change', () => {
    expect(goldenProblems(HASH_DIFF, ROW_DIFF)).toEqual([]);
    expect(goldenProblems('', '')).toEqual([]);
  });
});
