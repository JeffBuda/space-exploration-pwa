/**
 * Contract every registered minigame must satisfy. Adding a minigame to the registry runs
 * this suite against it automatically (see `minigames/registry.test.ts`).
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { MinigameBinding } from '@/engine/minigames/bind';

const keyOf = (index: number, attempt = 1): string =>
  `contract::${String(index)}::${String(attempt)}`;
const KEYS = Array.from({ length: 60 }, (_, index) => keyOf(index));

export function describeMinigameContract(binding: MinigameBinding): void {
  describe(`minigame contract: ${binding.kind}`, () => {
    it('the oracle always wins, so the bot can play it', () => {
      for (const key of KEYS) expect(binding.judge(key, binding.solve(key)).won, key).toBe(true);
    });

    it('an empty log (AFK) loses', () => {
      for (const key of KEYS) expect(binding.judge(key, { steps: 0, events: [] }).won).toBe(false);
    });

    it('is total on junk: never throws, never wins without playing', () => {
      fc.assert(
        fc.property(fc.anything(), fc.nat(50), (junk, index) => {
          expect(binding.judge(keyOf(index), junk).won).toBe(false);
        }),
        { numRuns: 300 }
      );
    });

    it('judging is deterministic', () => {
      const log = binding.solve(KEYS[3]);
      expect(binding.judge(KEYS[3], log)).toEqual(binding.judge(KEYS[3], log));
    });

    it('only reports transitions the machine declares', () => {
      const declared = new Set(binding.transitions.map(({ from, to }) => `${from}>${to}`));
      for (const key of KEYS) {
        const { trace } = binding.judge(key, binding.solve(key));
        for (const [, from, to] of trace) expect(declared.has(`${from}>${to}`)).toBe(true);
      }
    });

    it('the assist roll is 1..100, deterministic and salted by attempt', () => {
      const rolls = KEYS.map((key) => binding.assistRoll(key));
      rolls.forEach((roll, i) => {
        expect(roll).toEqual(binding.assistRoll(KEYS[i]));
        expect(roll.roll).toBeGreaterThanOrEqual(1);
        expect(roll.roll).toBeLessThanOrEqual(100);
        expect(roll.succeeded).toBe(roll.roll >= binding.assistThreshold);
      });
      const retry = KEYS.map((_, i) => binding.assistRoll(keyOf(i, 2)).roll);
      expect(retry).not.toEqual(rolls.map(({ roll }) => roll));
    });

    it('assist is a fair-ish coin: both outcomes occur over many keys', () => {
      const outcomes = new Set(KEYS.map((key) => binding.assistRoll(key).succeeded));
      expect(outcomes.size).toBe(2);
    });
  });
}
