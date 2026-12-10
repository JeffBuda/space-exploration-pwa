import { describe, expect, it } from 'vitest';
import {
  goldenFileOf,
  goldenHashChanged,
  goldenProblems,
  goldenSlugsOf,
  ledgerFileOf,
  ledgerRowAdded,
} from './goldenGuard.mjs';

const LF = String.fromCharCode(10);
const HASH_DIFF = [
  '@@ -1 +1 @@',
  "-export const SOLAR_FLARE_DODGE_GOLDEN_HASH = '6ae573ad';",
  "+export const SOLAR_FLARE_DODGE_GOLDEN_HASH = 'deadbeef';",
].join(LF);
const ROW_DIFF = [
  '@@ -6 +6,2 @@',
  '| MG-SOLAR-FLARE-DODGE-001 | 2026-12-10 | Re-record. | The Lander got a new pad. |',
  '+| MG-SOLAR-FLARE-DODGE-002 | 2026-12-10 | Re-record the golden hash. | The verdicts moved. |',
].join(LF);
const SLUG = 'solar-flare-dodge';

describe('goldenHashChanged', () => {
  it('sees a changed per-game hash constant', () => {
    expect(goldenHashChanged(HASH_DIFF)).toBe(true);
  });

  it('ignores other edits to the file', () => {
    expect(
      goldenHashChanged('@@ -5 +5 @@\n-export const KEY_COUNT = 40;\n+export const KEY_COUNT = 41;')
    ).toBe(false);
    expect(goldenHashChanged('')).toBe(false);
  });
});

describe('ledgerRowAdded', () => {
  it('needs an added row numbered by the game prefix', () => {
    expect(ledgerRowAdded(ROW_DIFF)).toBe(true);
    expect(ledgerRowAdded('+Some prose about MG-SOLAR-FLARE-DODGE-002')).toBe(false);
    expect(ledgerRowAdded('-| MG-SOLAR-FLARE-DODGE-001 | removed |')).toBe(false);
    expect(ledgerRowAdded('+| D-050 | a shared row |')).toBe(false);
  });
});

describe('goldenSlugsOf', () => {
  it('lists the games whose golden file changed', () => {
    expect(
      goldenSlugsOf([
        'src/minigames/signal-jammer/golden.ts',
        'src/minigames/signal-jammer/sim.ts',
        'src/minigames/cargo-snag/golden.ts',
        'src/lib/minigameGolden.ts',
      ])
    ).toEqual(['signal-jammer', 'cargo-snag']);
  });
});

describe('goldenProblems', () => {
  it('fails a changed hash without a ledger row', () => {
    expect(goldenProblems(SLUG, HASH_DIFF, '')).toEqual([
      `${goldenFileOf(SLUG)} changed its golden hash without a new row in ${ledgerFileOf(SLUG)}. Say why the verdicts changed.`,
    ]);
  });

  it('passes a changed hash with a ledger row, and a file without a hash change', () => {
    expect(goldenProblems(SLUG, HASH_DIFF, ROW_DIFF)).toEqual([]);
    expect(goldenProblems(SLUG, '', '')).toEqual([]);
  });
});
