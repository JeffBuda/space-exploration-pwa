/**
 * Contract checks over one typed sim run: pure functions that return the violations they find,
 * so a test can assert a deliberately bad sim produces exactly the code it should. The shared
 * contract suite runs them for every registered game (see `bind.ts`, `check`).
 */
import type { MinigameInputEvent } from './minigame.types';
import type { MinigameSim, SimState } from './minigame.sim.types';
import { inputRun, startRun, stepRun, type MinigameRun } from './run';
import { replayTo } from './replay';

interface PlannedInput<I> {
  readonly step: number;
  readonly input: I;
}

export type ViolationCode =
  | 'non-integer-state'
  | 'impure-step'
  | 'nondeterministic'
  | 'non-terminating'
  | 'idle-win'
  | 'terminal-not-absorbing'
  | 'prefix-mismatch'
  | 'codec-round-trip'
  | 'codec-not-total'
  | 'over-budget'
  | 'oracle-loses';

export interface Violation {
  readonly code: ViolationCode;
  readonly detail: string;
}

export interface CheckOptions {
  /**
   * Whether the oracle must end the run as a win (a corner of the parameter range may not).
   * Also gates the idle-must-lose check: a real config may never be won by doing nothing,
   * while a tuned corner that forgives, say, a fast unpowered descent may.
   */
  readonly expectWin: boolean;
}

const JUNK_INPUTS: readonly (readonly number[])[] = [
  [],
  [Number.NaN],
  [1.5],
  [-1],
  [Number.POSITIVE_INFINITY],
  [Number.MAX_SAFE_INTEGER + 2],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [-0, 0],
];

function nonIntegerPath(value: unknown, path: string): string | null {
  if (typeof value === 'number') return Number.isInteger(value) ? null : path;
  if (typeof value !== 'object' || value === null) return null;
  for (const [key, child] of Object.entries(value)) {
    const found = nonIntegerPath(child, `${path}.${key}`);
    if (found) return found;
  }
  return null;
}

function deepFreeze(value: unknown): void {
  if (typeof value !== 'object' || value === null) return;
  Object.values(value).forEach(deepFreeze);
  Object.freeze(value);
}

function frozenCopy<T>(value: T): T {
  const copy = structuredClone(value);
  deepFreeze(copy);
  return copy;
}

const violation = (code: ViolationCode, detail: string): Violation => ({ code, detail });

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

function groupByStep(events: readonly MinigameInputEvent[]) {
  return new Map(events.map((e) => [e.step, e.input]));
}

function run<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  config: C,
  events: readonly MinigameInputEvent[]
): readonly S[] {
  const due = groupByStep(events);
  const first = startRun(sim, config);
  const played = Array.from({ length: sim.maxSteps }).reduce<{
    readonly run: MinigameRun<S>;
    readonly states: readonly S[];
  }>(
    (acc) => {
      if (sim.isTerminal(acc.run.state)) return acc;
      const input = due.get(acc.run.state.step);
      const next = stepRun(sim, config, input ? inputRun(acc.run, input) : acc.run);
      return { run: next, states: [...acc.states, next.state] };
    },
    { run: first, states: [first.state] }
  );
  return played.states;
}

/** The state a run ends in, without keeping the history: an idle run of a long game stays linear. */
function lastOf<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  config: C,
  events: readonly MinigameInputEvent[]
): S {
  const due = groupByStep(events);
  return Array.from({ length: sim.maxSteps }).reduce<MinigameRun<S>>(
    (current) => {
      if (sim.isTerminal(current.state)) return current;
      const input = due.get(current.state.step);
      return stepRun(sim, config, input ? inputRun(current, input) : current);
    },
    startRun(sim, config)
  ).state;
}

function integerViolations(states: readonly SimState[]): readonly Violation[] {
  for (const state of states) {
    const path = nonIntegerPath(state, 'state');
    if (path) {
      return [violation('non-integer-state', `${path} at step ${String(state.step)}`)];
    }
  }
  return [];
}

function purityViolations<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  config: C,
  states: readonly S[],
  events: readonly MinigameInputEvent[]
): readonly Violation[] {
  const due = groupByStep(events);
  for (const state of states.slice(0, -1)) {
    const raw = due.get(state.step);
    const input = raw ? sim.decodeInput(raw) : null;
    try {
      sim.step(config, frozenCopy(state), input);
    } catch {
      return [
        { code: 'impure-step', detail: `step mutated its input state at ${String(state.step)}` },
      ];
    }
  }
  return [];
}

function terminationViolations<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  config: C,
  expectWin: boolean
): readonly Violation[] {
  const last = lastOf(sim, config, []);
  if (!sim.isTerminal(last))
    return [violation('non-terminating', `no terminal mode in ${String(sim.maxSteps)} steps`)];
  // Playing has no mid-game exit, so doing nothing must still end the run — losing.
  return expectWin && sim.isWin(last)
    ? [violation('idle-win', 'an idle run won without input')]
    : [];
}

function absorbingViolations<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  config: C,
  last: S
): readonly Violation[] {
  if (!sim.isTerminal(last)) return [];
  return same(sim.step(config, last, null), last)
    ? []
    : [violation('terminal-not-absorbing', `step changed the ${last.mode} state`)];
}

function prefixViolations<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  config: C,
  states: readonly S[],
  events: readonly MinigameInputEvent[]
): readonly Violation[] {
  const last = states.length - 1;
  const cuts = [0, 1, Math.floor(last / 3), Math.floor(last / 2), Math.max(0, last - 1), last];
  const log = { steps: sim.maxSteps, events };
  const bad = cuts.find((cut) => !same(replayTo(sim, config, log, cut).state, states[cut]));
  return bad === undefined
    ? []
    : [
        {
          code: 'prefix-mismatch',
          detail: `replaying to step ${String(bad)} differs from the full run`,
        },
      ];
}

function codecViolations<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  plan: readonly PlannedInput<I>[]
): readonly Violation[] {
  const drifted = plan.find(({ input }) => !same(sim.decodeInput(sim.encodeInput(input)), input));
  const notTotal = JUNK_INPUTS.find((junk) => {
    try {
      sim.decodeInput(junk);
      return false;
    } catch {
      return true;
    }
  });
  return [
    ...(drifted ? [violation('codec-round-trip', `step ${String(drifted.step)}`)] : []),
    ...(notTotal ? [violation('codec-not-total', JSON.stringify(notTotal))] : []),
  ];
}

function budgetViolations<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  events: readonly MinigameInputEvent[]
): readonly Violation[] {
  const { maxEvents, arity } = sim.inputBudget;
  const wide = events.some(({ input }) => input.length > arity);
  return events.length > maxEvents || wide
    ? [
        {
          code: 'over-budget',
          detail: `${String(events.length)} events, budget ${String(maxEvents)}`,
        },
      ]
    : [];
}

/** Every violation of the sim contract that one oracle run (and an idle run) can show. */
export function checkSim<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  config: C,
  plan: readonly PlannedInput<I>[],
  { expectWin }: CheckOptions
): readonly Violation[] {
  const events = plan.map(({ step, input }) => ({ step, input: sim.encodeInput(input) }));
  const states = run(sim, config, events);
  const last = states[states.length - 1];
  const won = sim.isTerminal(last) && sim.isWin(last);
  return [
    ...integerViolations(states),
    ...purityViolations(sim, config, states, events),
    ...(same(states, run(sim, config, events))
      ? []
      : [violation('nondeterministic', 'two runs of one log differ')]),
    ...terminationViolations(sim, config, expectWin),
    ...absorbingViolations(sim, config, last),
    ...prefixViolations(sim, config, states, events),
    ...codecViolations(sim, plan),
    ...budgetViolations(sim, events),
    ...(expectWin && !won ? [violation('oracle-loses', `ended in ${last.mode}`)] : []),
  ];
}
