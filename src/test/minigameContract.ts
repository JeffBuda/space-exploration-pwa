/**
 * Contract every registered minigame must satisfy. Adding a minigame to the registry runs
 * this suite against it automatically (see `minigames/registry.test.ts`).
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MINIGAME } from '@/engine/constants';
import type { MinigameBinding } from '@/engine/minigames/bind';
import { ASSIST_THRESHOLD_PARAM_ID } from '@/engine/minigames/minigame.types';
import { PROPERTY_RUNS } from './propertyBudget';

const keyOf = (index: number, attempt = 1): string =>
  `contract::${String(index)}::${String(attempt)}`;
const CORNER_KEYS = 8;
const KEYS = Array.from({ length: 60 }, (_, index) => keyOf(index));

/** Modes no declared transition leaves: the modes a finished run can end in. */
const terminalModesOf = (binding: MinigameBinding): ReadonlySet<string> => {
  const froms = new Set(binding.transitions.map(({ from }) => from));
  return new Set(binding.transitions.map(({ to }) => to).filter((mode) => !froms.has(mode)));
};

/**
 * With no mid-game exit, doing nothing must still end the run: in a terminal mode at or
 * before the countdown the log is played to (`maxSteps`). At the game's real params it must
 * also lose; a tuned corner may forgive an unpowered run, so corners assert termination only.
 */
function expectIdleEnds(
  binding: MinigameBinding,
  terminalModes: ReadonlySet<string>,
  key: string,
  mustLose: boolean,
  setup?: Parameters<MinigameBinding['judge']>[2]
): void {
  const verdict = binding.judge(key, { steps: binding.maxSteps, events: [] }, setup);
  if (mustLose) expect(verdict.won, key).toBe(false);
  expect(terminalModes.has(verdict.finalMode), `${key} ended in ${verdict.finalMode}`).toBe(true);
  expect(verdict.steps, key).toBeLessThanOrEqual(binding.maxSteps);
}

export function describeMinigameContract(binding: MinigameBinding): void {
  const terminalModes = terminalModesOf(binding);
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

    it('an idle run ends losing inside the countdown', () => {
      for (const key of KEYS) expectIdleEnds(binding, terminalModes, key, true);
    });

    it('is total on junk: never throws, never wins without playing', () => {
      fc.assert(
        fc.property(fc.anything(), fc.nat(50), (junk, index) => {
          expect(binding.judge(keyOf(index), junk).won).toBe(false);
        }),
        { numRuns: PROPERTY_RUNS }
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
          const setup = { params: { [id]: value } };
          const found = binding.check(key, setup, { expectWin: false });
          expect(found, `${id}=${String(value)} ${key}`).toEqual([]);
          expectIdleEnds(binding, terminalModes, key, false, setup);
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

    it('the Flip-a-Quark threshold is a param defaulting to the def threshold', () => {
      const spec = binding.params.find((candidate) => candidate.id === ASSIST_THRESHOLD_PARAM_ID);
      expect(spec, ASSIST_THRESHOLD_PARAM_ID).toEqual(
        expect.objectContaining({ min: 1, max: 100, default: binding.assistThreshold })
      );
      expect(binding.defaultParams[ASSIST_THRESHOLD_PARAM_ID]).toBe(binding.assistThreshold);
      expect(
        binding.params.filter((candidate) => candidate.id === ASSIST_THRESHOLD_PARAM_ID)
      ).toHaveLength(1);
    });

    it('a tuned threshold changes who wins without changing the roll', () => {
      for (const key of KEYS) {
        const bare = binding.assistRoll(key);
        const always = binding.assistRoll(key, {
          params: { [ASSIST_THRESHOLD_PARAM_ID]: 1 },
        });
        const hardest = binding.assistRoll(key, {
          params: { [ASSIST_THRESHOLD_PARAM_ID]: 100 },
        });
        expect(always).toEqual({ roll: bare.roll, threshold: 1, succeeded: true });
        expect(hardest).toEqual({
          roll: bare.roll,
          threshold: 100,
          succeeded: bare.roll >= 100,
        });
        // Absent or junk params roll at the default, as an old save's run would.
        expect(binding.assistRoll(key, { params: {} }).threshold).toBe(binding.assistThreshold);
        expect(binding.assistRoll(key, { params: { nope: 1 } }).threshold).toBe(
          binding.assistThreshold
        );
      }
    });
  });
}
