/**
 * Password Haxr as an extended state machine. Modes: BREACHING (running), then BREACHED (all six
 * slots cracked: a win) or EXPIRED (the time to live ran out). A guess is checked against the
 * active slot only: a hit locks it and moves on, a miss rules the letter out for that slot.
 * Integer-only, so every engine agrees.
 */
import { MINIGAME } from '@/engine/constants';
import type { MinigameSim } from '@/engine/minigames/minigame.sim.types';
import type { MinigameTransition } from '@/engine/minigames/minigame.types';
import { LETTER_COUNT, PASSWORD_HAXR } from './constants';
import type { HaxrConfig, HaxrInput, HaxrSimState } from './types';

/** The longest any run can last: the sim ends sooner when the config's time limit is shorter. */
export const HAXR_MAX_STEPS = PASSWORD_HAXR.TIME_LIMIT_SECONDS.MAX * MINIGAME.STEPS_PER_SECOND;

/** The step at which this config's cipher expires. */
export const haxrLimitSteps = (config: HaxrConfig): number =>
  config.timeLimitSeconds * MINIGAME.STEPS_PER_SECOND;

export const isRuledOut = (tried: number, letter: number): boolean => ((tried >> letter) & 1) === 1;

function guess(config: HaxrConfig, state: HaxrSimState, letter: number): HaxrSimState {
  if (isRuledOut(state.tried, letter)) return state;
  if (letter === config.code[state.cursor]) {
    return { ...state, cursor: state.cursor + 1, tried: 0, lastLetter: letter, lastResult: 'HIT' };
  }
  return {
    ...state,
    tried: state.tried | (1 << letter),
    misses: state.misses + 1,
    lastLetter: letter,
    lastResult: 'MISS',
  };
}

function stepBreaching(
  config: HaxrConfig,
  state: HaxrSimState,
  input: HaxrInput | null
): HaxrSimState {
  const guessed = input ? guess(config, state, input.letter) : state;
  const step = state.step + 1;
  if (guessed.cursor >= PASSWORD_HAXR.CODE_LENGTH) return { ...guessed, step, mode: 'BREACHED' };
  if (step >= haxrLimitSteps(config)) return { ...guessed, step, mode: 'EXPIRED' };
  return { ...guessed, step };
}

function stepHaxr(config: HaxrConfig, state: HaxrSimState, input: HaxrInput | null): HaxrSimState {
  switch (state.mode) {
    case 'BREACHING':
      return stepBreaching(config, state, input);
    case 'BREACHED':
    case 'EXPIRED':
      return state;
  }
}

const TRANSITIONS: readonly MinigameTransition[] = [
  { from: 'BREACHING', to: 'BREACHING', on: 'step' },
  { from: 'BREACHING', to: 'BREACHED', on: 'last slot cracked' },
  { from: 'BREACHING', to: 'EXPIRED', on: 'time to live ran out' },
];

function decodeInput(raw: readonly number[]): HaxrInput | null {
  const [letter] = raw;
  if (raw.length !== 1 || !Number.isInteger(letter) || letter < 0 || letter >= LETTER_COUNT) {
    return null;
  }
  return { letter };
}

export const PASSWORD_HAXR_SIM: MinigameSim<HaxrConfig, HaxrSimState, HaxrInput> = {
  maxSteps: HAXR_MAX_STEPS,
  inputBudget: { maxEvents: MINIGAME.MAX_LOG_EVENTS, arity: 1 },
  transitions: TRANSITIONS,
  init: () => ({
    mode: 'BREACHING',
    step: 0,
    cursor: 0,
    tried: 0,
    misses: 0,
    lastLetter: -1,
    lastResult: 'NONE',
  }),
  step: stepHaxr,
  isTerminal: (state) => state.mode !== 'BREACHING',
  isWin: (state) => state.mode === 'BREACHED',
  decodeInput,
  encodeInput: (input) => [input.letter],
};
