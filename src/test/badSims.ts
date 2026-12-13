/**
 * Deliberately broken sims, each with the violation codes the contract checks must report for it.
 * The suite that proves the contract cannot quietly weaken: if a check stops firing, its fixture
 * here fails (see `badSims.test.ts`).
 */
import type { MinigameSim, SimState } from '@/engine/minigames/minigame.sim.types';
import type { ViolationCode } from '@/engine/minigames/simChecks';

export interface CounterState extends SimState {
  readonly n: number;
  readonly ratio?: number;
  readonly seen?: number;
}

interface PlannedStep {
  readonly step: number;
  readonly input: number;
}

const MAX_STEPS = 10;
const WIN_AT = 3;

const advance = (state: CounterState, input: number | null, extra: number): CounterState => {
  const n = state.n + (input ?? 0) + extra;
  const step = state.step + 1;
  if (n >= WIN_AT) return { ...state, mode: 'WON', step, n };
  return { ...state, mode: step >= MAX_STEPS ? 'LOST' : 'RUN', step, n };
};

/** A sound machine: input `3` at step 0 wins; no input times out. */
export const GOOD_SIM: MinigameSim<null, CounterState, number> = {
  maxSteps: MAX_STEPS,
  inputBudget: { maxEvents: 4, arity: 1 },
  transitions: [
    { from: 'RUN', to: 'WON', on: 'reach' },
    { from: 'RUN', to: 'LOST', on: 'timeout' },
  ],
  init: () => ({ mode: 'RUN', step: 0, n: 0 }),
  step: (_config, state, input) => (state.mode === 'RUN' ? advance(state, input, 0) : state),
  isTerminal: (state) => state.mode !== 'RUN',
  isWin: (state) => state.mode === 'WON',
  decodeInput: (raw) => (raw.length === 1 && Number.isInteger(raw[0]) ? raw[0] : null),
  encodeInput: (input) => [input],
};

export const WINNING_PLAN: readonly PlannedStep[] = [{ step: 0, input: WIN_AT }];

let calls = 0;

export interface BadSim {
  readonly sim: MinigameSim<null, CounterState, number>;
  readonly plan: readonly PlannedStep[];
  readonly expectWin: boolean;
  readonly expected: readonly ViolationCode[];
}

const bad = (
  patch: Partial<MinigameSim<null, CounterState, number>>,
  expected: readonly ViolationCode[],
  plan: readonly PlannedStep[] = WINNING_PLAN,
  expectWin = true
): BadSim => ({ sim: { ...GOOD_SIM, ...patch }, plan, expectWin, expected });

export const BAD_SIMS: Readonly<Record<string, BadSim>> = {
  'uses a float': bad(
    {
      step: (_c, state, input) =>
        state.mode === 'RUN' ? { ...advance(state, input, 0), ratio: state.step + 0.5 } : state,
    },
    ['non-integer-state']
  ),
  'mutates its input state': bad(
    {
      step: (_c, state, input) => {
        Object.assign(state, { n: state.n + 1 });
        return advance(state, input, 0);
      },
    },
    ['impure-step']
  ),
  'reads a module-level counter': bad(
    {
      step: (_c, state, input) =>
        state.mode === 'RUN' ? { ...advance(state, input, 0), seen: calls++ } : state,
    },
    ['nondeterministic', 'prefix-mismatch'],
    [],
    false
  ),
  'never terminates': bad({ isTerminal: () => false }, ['non-terminating', 'oracle-loses']),
  'wins by doing nothing': bad(
    {
      step: (_c, state, input) => (state.mode === 'RUN' ? advance(state, input, 1) : state),
    },
    ['idle-win']
  ),
  'keeps stepping a finished run': bad(
    {
      step: (_c, state, input) =>
        state.mode === 'RUN' ? advance(state, input, 0) : { ...state, step: state.step + 1 },
    },
    ['terminal-not-absorbing']
  ),
  'decodes what it did not encode': bad({ decodeInput: (raw) => (raw[0] ?? 0) + 1 }, [
    'codec-round-trip',
  ]),
  'throws on junk input': bad(
    {
      decodeInput: (raw) => {
        if (raw.length === 0) throw new Error('empty');
        return Number.isInteger(raw[0]) ? raw[0] : null;
      },
    },
    ['codec-not-total']
  ),
  'has an oracle that loses': bad({}, ['oracle-loses'], [{ step: 0, input: 0 }]),
  'has an oracle over the input budget': bad(
    {},
    ['over-budget'],
    [0, 1, 2, 3, 4].map((step) => ({ step, input: 0 })),
    false
  ),
};
