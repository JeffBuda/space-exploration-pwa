import { lookup } from '@/lib/records';
import type { Observation } from '@/playkit/types';
import type { CheckedProgram } from '../check/check';
import type { Callable } from '../host/planCommand';
import type { PlannedAction } from '../host/plannedAction';
import { tickCadenceFor, tickDeltaFor } from './fastForward';
import { fingerprint } from './fingerprint';
import { activatePyBot, createIdlePyBot, type PyBotState, type RunnerGameState } from './state';
import { step, type StepDeps, type StepResult } from './step';

export { tickCadenceFor };

const DEFAULT_MAX_STEPS = 10_000;
const DEFAULT_MAX_GAME_SECONDS = 3_600;
const ACK_RESULT_ACTION: PlannedAction = Object.freeze({ type: 'MINIGAME_ACKNOWLEDGE_RESULT' });

/** One script execution recorded by `runHeadless` for trace comparison. */
export interface HarnessTraceEntry {
  readonly elapsedSeconds: number;
  readonly fingerprint: string;
  readonly actionTypes: readonly PlannedAction['type'][];
}

export interface HeadlessOptions<S extends RunnerGameState = RunnerGameState> {
  readonly program: CheckedProgram;
  readonly initialState: S;
  readonly reduce: (state: S, action: PlannedAction) => S;
  readonly observe: (state: S) => Observation;
  readonly callable?: Callable;
  readonly maxSteps?: number;
  readonly maxGameSeconds?: number;
  readonly fastForward?: boolean;
  readonly autoAcknowledgePendingResult?: boolean;
  readonly seed?: number;
}

export interface HeadlessResult<S extends RunnerGameState = RunnerGameState> {
  readonly state: S;
  readonly pybot: PyBotState;
  readonly steps: number;
  readonly trace: readonly HarnessTraceEntry[];
  readonly consoleLines: readonly string[];
  readonly stopReason: 'FAULT' | 'ENDED' | 'PAUSED' | 'IDLE' | 'MAX_STEPS' | 'MAX_SECONDS';
}

interface HarnessAcc<S extends RunnerGameState> {
  readonly state: S;
  readonly pybot: PyBotState;
  readonly steps: number;
  readonly trace: readonly HarnessTraceEntry[];
  readonly consoleLines: readonly string[];
  readonly done: boolean;
  readonly stopReason: HeadlessResult<S>['stopReason'];
}

interface HarnessConfig<S extends RunnerGameState> {
  readonly deps: StepDeps<S>;
  readonly maxGameSeconds: number;
  readonly fastForward: boolean;
  readonly autoAcknowledge: boolean;
}

function tickActionFor(state: RunnerGameState, deltaSeconds: number): PlannedAction {
  const destinationId = state.activeHop?.toNodeId;
  const destinationHasSpaceport =
    destinationId === undefined
      ? false
      : (lookup(state.universeNodes, destinationId)?.hasSpaceport ?? false);
  return {
    type: 'TICK',
    payload: { deltaMs: deltaSeconds * 1000, deltaSeconds, destinationHasSpaceport },
  };
}

function applyAll<S extends RunnerGameState>(
  reduce: StepDeps<S>['reduce'],
  state: S,
  actions: readonly PlannedAction[]
): S {
  return actions.reduce<S>((current, action) => reduce(current, action), state);
}

function stopReasonForMode(mode: PyBotState['mode']): HeadlessResult['stopReason'] {
  if (mode === 'FAULT') return 'FAULT';
  if (mode === 'ENDED') return 'ENDED';
  if (mode === 'PAUSED') return 'PAUSED';
  return 'IDLE';
}

function maybeAutoAck<S extends RunnerGameState>(
  state: S,
  actions: readonly PlannedAction[],
  config: HarnessConfig<S>
): S {
  const alreadyAcked = actions.some((action) => action.type === 'MINIGAME_ACKNOWLEDGE_RESULT');
  if (!config.autoAcknowledge || alreadyAcked || state.minigames.pendingResult == null) {
    return state;
  }
  return config.deps.reduce(state, ACK_RESULT_ACTION);
}

function appendTraceAndConsole<S extends RunnerGameState>(
  acc: HarnessAcc<S>,
  beforeFp: string,
  result: StepResult
): { readonly trace: readonly HarnessTraceEntry[]; readonly consoleLines: readonly string[] } {
  const trace = result.executed
    ? [
        ...acc.trace,
        {
          elapsedSeconds: acc.state.elapsedSeconds,
          fingerprint: beforeFp,
          actionTypes: result.actions.map((action) => action.type),
        },
      ]
    : acc.trace;
  const consoleLines =
    result.consoleLines.length > 0
      ? [...acc.consoleLines, ...result.consoleLines]
      : acc.consoleLines;
  return { trace, consoleLines };
}

function advanceOne<S extends RunnerGameState>(
  acc: HarnessAcc<S>,
  config: HarnessConfig<S>
): HarnessAcc<S> {
  if (acc.done) return acc;
  if (acc.state.elapsedSeconds >= config.maxGameSeconds) {
    return { ...acc, done: true, stopReason: 'MAX_SECONDS' };
  }
  const beforeFp = fingerprint(acc.state);
  const result = step(acc.state, acc.pybot, config.deps);
  const { trace, consoleLines } = appendTraceAndConsole(acc, beforeFp, result);
  const steps = acc.steps + 1;
  if (result.pybot.mode !== 'ACTIVE') {
    return {
      state: acc.state,
      pybot: result.pybot,
      steps,
      trace,
      consoleLines,
      done: true,
      stopReason: stopReasonForMode(result.pybot.mode),
    };
  }
  const afterActions = maybeAutoAck(
    applyAll(config.deps.reduce, acc.state, result.actions),
    result.actions,
    config
  );
  const delta = tickDeltaFor(afterActions, result.pybot, config, result.actions.length > 0);
  const state = config.deps.reduce(afterActions, tickActionFor(afterActions, delta));
  return {
    state,
    pybot: result.pybot,
    steps,
    trace,
    consoleLines,
    done: false,
    stopReason: 'MAX_STEPS',
  };
}

function buildConfig<S extends RunnerGameState>(options: HeadlessOptions<S>): HarnessConfig<S> {
  return {
    deps: {
      reduce: options.reduce,
      observe: options.observe,
      program: options.program,
      callable: options.callable ?? (() => true),
    },
    maxGameSeconds: options.maxGameSeconds ?? DEFAULT_MAX_GAME_SECONDS,
    fastForward: options.fastForward ?? false,
    autoAcknowledge: options.autoAcknowledgePendingResult ?? false,
  };
}

/**
 * Drive a checked PyBot script headlessly against the supplied reducer and observer (S4-3).
 * Uses the exact UI tick cadence (`TICK_CADENCE_MS`); `fastForward` skips only provably event-free spans.
 */
export function runHeadless<S extends RunnerGameState>(
  options: HeadlessOptions<S>
): HeadlessResult<S> {
  const config = buildConfig(options);
  const pybot = activatePyBot(createIdlePyBot(options.seed ?? 0), {
    scriptId: 'headless',
    scriptName: 'headless',
    source: '',
    languageVersion: 1,
    nowSeconds: options.initialState.elapsedSeconds,
  });
  const start: HarnessAcc<S> = {
    state: options.initialState,
    pybot,
    steps: 0,
    trace: [],
    consoleLines: [],
    done: false,
    stopReason: 'MAX_STEPS',
  };
  const finalAcc = Array.from({ length: options.maxSteps ?? DEFAULT_MAX_STEPS }).reduce<
    HarnessAcc<S>
  >((acc) => advanceOne(acc, config), start);
  const { state, pybot: endBot, steps, trace, consoleLines, stopReason } = finalAcc;
  return { state, pybot: endBot, steps, trace, consoleLines, stopReason };
}
