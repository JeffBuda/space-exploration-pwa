/**
 * Contract every registered minigame must satisfy. Adding a minigame to the registry runs
 * this suite against it automatically (see `minigames/registry.test.ts`).
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MINIGAME } from '@/engine/constants';
import type { MinigameBinding } from '@/engine/minigames/bind';

const keyOf = (index: number, attempt = 1): string =>
  `contract::${String(index)}::${String(attempt)}`;
const CORNER_KEYS = 8;
const KEYS = Array.from({ length: 60 }, (_, index) => keyOf(index));

export function describeMinigameContract(binding: MinigameBinding): void {
  describe(`minigame contract: ${binding.kind}`, () => {
    it('the oracle always wins, so the bot can play it', () => {
      for (const key of KEYS) expect(binding.judge(key, binding.solve(key)).won, key).toBe(true);
    });

    it('declares valid whole-number params whose defaults are what a run starts with', () => {
      const ids = binding.params.map((spec) => spec.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const spec of binding.params) {
        expect([spec.min, spec.max, spec.default].every(Number.isInteger), spec.id).toBe(true);
        expect(spec.min <= spec.default && spec.default <= spec.max, spec.id).toBe(true);
        expect(spec.label.length * spec.unit.length * spec.effect.length, spec.id).toBeGreaterThan(
          0
        );
        expect(binding.defaultParams[spec.id]).toBe(spec.default);
      }
    });

    it('judges the same with no params, the defaults, and a junk snapshot', () => {
      const key = KEYS[5];
      const log = binding.solve(key);
      expect(binding.judge(key, log, { params: binding.defaultParams })).toEqual(
        binding.judge(key, log)
      );
      expect(binding.judge(key, log, { params: { nope: 1 } })).toEqual(binding.judge(key, log));
      expect(binding.solve(key, { params: binding.defaultParams })).toEqual(log);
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

    it('satisfies the sim contract on every oracle run (G-09)', () => {
      for (const key of KEYS) expect(binding.check(key), key).toEqual([]);
    });

    it('survives the corner of every parameter range (G-17)', () => {
      const keys = KEYS.slice(0, CORNER_KEYS);
      const corners = binding.params.flatMap((spec) =>
        [spec.min, spec.max].map((value) => ({ id: spec.id, value }))
      );
      for (const { id, value } of corners) {
        for (const key of keys) {
          const found = binding.check(key, { params: { [id]: value } }, { expectWin: false });
          expect(found, `${id}=${String(value)} ${key}`).toEqual([]);
        }
      }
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

    it('the oracle log fits the input budget', () => {
      for (const key of KEYS) {
        const { events } = binding.solve(key);
        expect(events.length, key).toBeLessThanOrEqual(binding.inputBudget.maxEvents);
        for (const { input } of events) {
          expect(input.length).toBeLessThanOrEqual(binding.inputBudget.arity);
        }
      }
    });

    it('a max-rate legal input stream fits the input budget', () => {
      const every = Math.ceil(MINIGAME.STEPS_PER_SECOND / MINIGAME.MAX_INPUTS_PER_SECOND);
      expect(Math.ceil(binding.maxSteps / every)).toBeLessThanOrEqual(
        binding.inputBudget.maxEvents
      );
    });

    it('an over-budget log is judged on its prefix, not emptied', () => {
      const winning = binding.solve(KEYS[1]);
      const filler = Array.from({ length: binding.inputBudget.maxEvents + 50 }, () => ({
        step: 0,
        input: winning.events[0].input,
      }));
      const verdict = binding.judge(KEYS[1], { steps: winning.steps, events: filler });
      expect(verdict.steps).toBeGreaterThan(0);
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
