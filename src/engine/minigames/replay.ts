/**
 * Replay: the reducer's only judge of a minigame. It validates the submitted log (junk means
 * an empty log, which is a loss; too many events are cut off), then plays the same run API the UI used.
 */
import { MINIGAME } from '../constants';
import type {
  MinigameInputEvent,
  MinigameLog,
  MinigameTraceEntry,
  MinigameVerdict,
} from './minigame.types';
import type { InputBudget, MinigameSim, SimState } from './minigame.sim.types';
import { inputRun, startRun, stepRun, type MinigameRun } from './run';

export const EMPTY_LOG: MinigameLog = { steps: 0, events: [] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const DEFAULT_BUDGET: InputBudget = {
  maxEvents: MINIGAME.MAX_LOG_EVENTS,
  arity: MINIGAME.MAX_INPUT_VALUES,
};

function isIntegerList(value: unknown, arity: number): value is number[] {
  return (
    Array.isArray(value) && value.length <= arity && value.every((item) => Number.isInteger(item))
  );
}

function asEvent(value: unknown, arity: number): MinigameInputEvent | null {
  if (!isRecord(value)) return null;
  const { step, input } = value;
  if (typeof step !== 'number' || !Number.isInteger(step) || step < 0) return null;
  return isIntegerList(input, arity) ? { step, input } : null;
}

/** Keeps the first `maxEvents` events; a longer list is judged on its prefix, never emptied. */
function asEvents(value: unknown, budget: InputBudget): MinigameInputEvent[] | null {
  if (!Array.isArray(value)) return null;
  const events = value.slice(0, budget.maxEvents).map((event) => asEvent(event, budget.arity));
  const valid = events.filter((event) => event !== null);
  const ordered = valid.every((event, i) => i === 0 || event.step >= valid[i - 1].step);
  return valid.length === events.length && ordered ? valid : null;
}

/** The log if it is well formed; events beyond the budget are cut off. Otherwise the empty (losing) log. */
export function normalizeLog(
  raw: unknown,
  maxSteps: number,
  budget: InputBudget = DEFAULT_BUDGET
): MinigameLog {
  if (!isRecord(raw)) return EMPTY_LOG;
  const { steps } = raw;
  const events = asEvents(raw.events, budget);
  if (typeof steps !== 'number' || !Number.isInteger(steps) || steps < 0 || !events) {
    return EMPTY_LOG;
  }
  return { steps: Math.min(steps, maxSteps), events };
}

interface Played<S extends SimState> {
  readonly run: MinigameRun<S>;
  readonly trace: readonly MinigameTraceEntry[];
}

function eventsByStep(events: readonly MinigameInputEvent[]) {
  const grouped = events.reduce<Record<number, MinigameInputEvent[]>>(
    (acc, event) => ({
      ...acc,
      [event.step]: [...(acc[event.step] ?? []), event],
    }),
    {}
  );
  return new Map(Object.entries(grouped).map(([k, v]) => [Number(k), v]));
}

function playStep<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  config: C,
  due: ReadonlyMap<number, readonly MinigameInputEvent[]>,
  played: Played<S>
): Played<S> {
  if (sim.isTerminal(played.run.state)) return played;
  const before = played.run.state;
  const fed = (due.get(before.step) ?? []).reduce(
    (run, event) => inputRun(run, event.input),
    played.run
  );
  const run = stepRun(sim, config, fed);
  if (run.state.mode === before.mode) return { run, trace: played.trace };
  return { run, trace: [...played.trace, [before.step, before.mode, run.state.mode]] };
}

/** Plays `log` up to (but not including) step `untilStep`; for debugging a submitted run. */
export function replayTo<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  config: C,
  log: MinigameLog,
  untilStep: number
): MinigameVerdict & { readonly state: S } {
  const limit = Math.min(log.steps, sim.maxSteps, untilStep);
  const start: Played<S> = { run: startRun(sim, config), trace: [] };
  const due = eventsByStep(log.events);
  const { run, trace } = Array.from({ length: Math.max(0, limit) }).reduce<Played<S>>(
    (played) => playStep(sim, config, due, played),
    start
  );
  return {
    won: sim.isWin(run.state),
    steps: run.state.step,
    finalMode: run.state.mode,
    trace,
    state: run.state,
  };
}

/** The verdict for a whole submitted log. */
export function replay<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  config: C,
  log: MinigameLog
): MinigameVerdict {
  const { won, steps, finalMode, trace } = replayTo(sim, config, log, log.steps);
  return { won, steps, finalMode, trace };
}
