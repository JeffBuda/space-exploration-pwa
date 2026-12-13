import { describe, expect, it } from 'vitest';
import { haxrConfigFor } from './config';
import { PASSWORD_HAXR, LETTER_COUNT } from './constants';
import { haxrOracle } from './oracle';
import { PASSWORD_HAXR_PARAMS } from './params';
import { HAXR_MAX_STEPS, PASSWORD_HAXR_SIM as sim, haxrLimitSteps, isRuledOut } from './sim';
import type { HaxrConfig, HaxrSimState } from './types';

const CONFIG: HaxrConfig = { code: [7, 4, 11, 11, 14, 25], timeLimitSeconds: 12 };

function play(
  config: HaxrConfig,
  guesses: Readonly<Record<number, number>>,
  steps: number
): HaxrSimState {
  return Array.from({ length: steps }).reduce<HaxrSimState>((state, _, step) => {
    const letter = guesses[step];
    return sim.step(config, state, letter === undefined ? null : { letter });
  }, sim.init(config));
}

describe('Password Haxr sim', () => {
  it('starts with nothing cracked and no guess made', () => {
    expect(sim.init(CONFIG)).toEqual({
      mode: 'BREACHING',
      step: 0,
      cursor: 0,
      tried: 0,
      misses: 0,
      lastLetter: -1,
      lastResult: 'NONE',
    });
  });

  it('locks a correct letter and moves to the next slot', () => {
    expect(play(CONFIG, { 0: 7 }, 1)).toMatchObject({
      cursor: 1,
      tried: 0,
      misses: 0,
      lastLetter: 7,
      lastResult: 'HIT',
    });
  });

  it('rules a wrong letter out for the active slot without losing progress', () => {
    const state = play(CONFIG, { 0: 7, 1: 0, 2: 1 }, 3);
    expect(state).toMatchObject({ cursor: 1, misses: 2, lastLetter: 1, lastResult: 'MISS' });
    expect(isRuledOut(state.tried, 0)).toBe(true);
    expect(isRuledOut(state.tried, 1)).toBe(true);
    expect(isRuledOut(state.tried, 2)).toBe(false);
  });

  it('forgets the ruled-out letters when the slot locks', () => {
    expect(play(CONFIG, { 0: 7, 1: 0, 2: 4 }, 3)).toMatchObject({ cursor: 2, tried: 0, misses: 1 });
  });

  it('ignores a letter that is already ruled out, so a double tap costs nothing', () => {
    expect(play(CONFIG, { 0: 0, 1: 0 }, 2)).toMatchObject({ misses: 1, cursor: 0 });
  });

  it('wins on the last slot, on the step of the final guess', () => {
    const guesses = Object.fromEntries(CONFIG.code.map((letter, step) => [step, letter]));
    expect(play(CONFIG, guesses, CONFIG.code.length)).toMatchObject({
      mode: 'BREACHED',
      cursor: PASSWORD_HAXR.CODE_LENGTH,
      step: CONFIG.code.length,
    });
  });

  it('expires when the time to live runs out', () => {
    const limit = haxrLimitSteps(CONFIG);
    expect(play(CONFIG, {}, limit - 1).mode).toBe('BREACHING');
    expect(play(CONFIG, {}, limit)).toMatchObject({ mode: 'EXPIRED', step: limit });
  });

  it('counts a guess made on the very last step', () => {
    const limit = haxrLimitSteps(CONFIG);
    expect(play(CONFIG, { [limit - 1]: 7 }, limit)).toMatchObject({ mode: 'EXPIRED', cursor: 1 });
  });

  it('stays put once it has ended', () => {
    const won = play(CONFIG, Object.fromEntries(CONFIG.code.map((l, s) => [s, l])), 6);
    expect(sim.step(CONFIG, won, { letter: 3 })).toBe(won);
    const expired = play(CONFIG, {}, haxrLimitSteps(CONFIG));
    expect(sim.step(CONFIG, expired, null)).toBe(expired);
  });

  it('fits its longest time limit inside maxSteps', () => {
    expect(sim.maxSteps).toBe(HAXR_MAX_STEPS);
    expect(haxrLimitSteps({ ...CONFIG, timeLimitSeconds: 60 })).toBe(HAXR_MAX_STEPS);
  });
});

describe('Password Haxr input codec', () => {
  it('round-trips every letter', () => {
    for (let letter = 0; letter < LETTER_COUNT; letter += 1) {
      expect(sim.decodeInput(sim.encodeInput({ letter }))).toEqual({ letter });
    }
  });

  it('rejects anything that is not one letter index', () => {
    const junk = [[], [1, 2], [-1], [LETTER_COUNT], [1.5], [Number.NaN], [Number.MAX_SAFE_INTEGER]];
    expect(junk.map((raw) => sim.decodeInput(raw))).toEqual(junk.map(() => null));
  });
});

describe('Password Haxr config', () => {
  it('is the same for the same key and different for another', () => {
    expect(haxrConfigFor('a')).toEqual(haxrConfigFor('a'));
    expect(haxrConfigFor('a').code).not.toEqual(haxrConfigFor('b').code);
  });

  it('draws six letters of the alphabet', () => {
    const { code } = haxrConfigFor('some-key');
    expect(code).toHaveLength(PASSWORD_HAXR.CODE_LENGTH);
    expect(code.every((letter) => Number.isInteger(letter) && letter >= 0 && letter < 26)).toBe(
      true
    );
  });

  it('draws as many slots as the codeLength param asks for, clamped', () => {
    expect(haxrConfigFor('a', { codeLength: 8 }).code).toHaveLength(8);
    expect(haxrConfigFor('a', { codeLength: 99 }).code).toHaveLength(8);
    expect(haxrConfigFor('a', { codeLength: 1 }).code).toHaveLength(4);
  });

  it('takes the time limit from the params and clamps it to the range', () => {
    const [spec] = PASSWORD_HAXR_PARAMS;
    expect(haxrConfigFor('a').timeLimitSeconds).toBe(spec.default);
    expect(haxrConfigFor('a', { timeLimitSeconds: 20 }).timeLimitSeconds).toBe(20);
    expect(haxrConfigFor('a', { timeLimitSeconds: 1 }).timeLimitSeconds).toBe(spec.min);
    expect(haxrConfigFor('a', { timeLimitSeconds: 999 }).timeLimitSeconds).toBe(spec.max);
  });
});

describe('Password Haxr oracle', () => {
  it('tries the alphabet in order in each slot, one guess per step', () => {
    const plan = haxrOracle({ code: [2, 0, 1, 0, 0, 0], timeLimitSeconds: 12 });
    expect(plan.map(({ input }) => input.letter)).toEqual([0, 1, 2, 0, 0, 1, 0, 0, 0]);
    expect(plan.map(({ step }) => step)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('wins the shortest time limit even on the longest possible code', () => {
    const config: HaxrConfig = { code: [25, 25, 25, 25, 25, 25], timeLimitSeconds: 12 };
    const plan = haxrOracle(config);
    expect(plan).toHaveLength(156);
    const end = plan.reduce((state, { input }) => sim.step(config, state, input), sim.init(config));
    expect(end.mode).toBe('BREACHED');
  });
});
