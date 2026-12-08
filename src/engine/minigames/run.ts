/**
 * A minigame run: the one place that defines how inputs meet steps. An input logged at step N
 * is applied by the transition that takes the sim from step N to N+1; the last input logged at
 * the same step wins. The UI plays a run live and the reducer replays the same API from the
 * submitted log, so a run and its replay cannot drift apart.
 */
import type { MinigameInputEvent, MinigameLog } from './minigame.types';
import type { MinigameSim, SimState } from './minigame.sim.types';

export interface MinigameRun<S extends SimState> {
  readonly state: S;
  readonly events: readonly MinigameInputEvent[];
  /** The raw input for the step about to run, or null. */
  readonly pending: readonly number[] | null;
}

export function startRun<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  config: C
): MinigameRun<S> {
  return { state: sim.init(config), events: [], pending: null };
}

/** Logs `input` for the step about to run (replacing an earlier input at the same step). */
export function inputRun<S extends SimState>(
  run: MinigameRun<S>,
  input: readonly number[]
): MinigameRun<S> {
  const step = run.state.step;
  const last = run.events.at(-1);
  const kept = last?.step === step ? run.events.slice(0, -1) : run.events;
  return { ...run, events: [...kept, { step, input }], pending: input };
}

/** Runs one fixed step; a finished sim stays put. */
export function stepRun<C, S extends SimState, I>(
  sim: MinigameSim<C, S, I>,
  config: C,
  run: MinigameRun<S>
): MinigameRun<S> {
  if (sim.isTerminal(run.state)) return run;
  const input = run.pending ? sim.decodeInput(run.pending) : null;
  return { ...run, state: sim.step(config, run.state, input), pending: null };
}

export function runLog<S extends SimState>(run: MinigameRun<S>): MinigameLog {
  return { steps: run.state.step, events: run.events };
}
