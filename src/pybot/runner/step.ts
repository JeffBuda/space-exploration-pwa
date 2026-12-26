import type { Observation } from '@/playkit/types';
import { omitKey } from '@/lib/records';
import type { CheckedProgram } from '../check/check';
import type { Callable, CommandCall } from '../host/planCommand';
import type { PlannedAction } from '../host/plannedAction';
import { runAndPlan, type PlannedRunInput } from '../host/runAndPlan';
import type { DebugEvent } from '../vm/debugTypes';
import type { PyError } from '../vm/errors';
import type { InstructionRecord } from '../vm/instructionTrace';
import type { RunReport, Usage } from '../vm/run';
import { fingerprint, HEARTBEAT_SECONDS, isRunDue } from './fingerprint';
import { isMinigamePhase, resolveHostMinigame } from './hostMinigame';
import { knownMapOf } from './knownMap';
import { applyAll, changedNothing } from './stateChanges';
import {
  canonicalJson,
  jsonToValue,
  memoryKeySizes,
  traceToStackFrames,
  valueToJson,
  type PyBotFault,
  type PyBotState,
  type RunnerGameState,
} from './state';

/** Dependencies injected into `step()` so the runner never imports the game or concrete minigames. */
export interface StepDeps<S extends RunnerGameState = RunnerGameState> {
  readonly reduce: (state: S, action: PlannedAction) => S;
  readonly observe: (state: S) => Observation;
  readonly program: CheckedProgram;
  readonly callable: Callable;
  /** Records every metered charge of the run into `StepResult.trace`. Off when absent; it never changes the outcome. */
  readonly trace?: boolean;
}

/** Pure output of one runner evaluation (SPEC.md section 4). */
export interface StepResult {
  readonly executed: boolean;
  readonly pybot: PyBotState;
  readonly actions: readonly PlannedAction[];
  readonly command: CommandCall | null;
  readonly consoleLines: readonly string[];
  readonly debugEvents: readonly DebugEvent[];
  /** The run's instruction trace; empty when the run was not traced, did not execute, or was a minigame step. */
  readonly trace: readonly InstructionRecord[];
  readonly usage: Usage | null;
  readonly dirty: boolean;
  readonly logged: boolean;
  readonly pauseReason: string | null;
}

interface RunContext<S extends RunnerGameState> {
  readonly state: S;
  readonly pybot: PyBotState;
  readonly fp: string;
}

function noopResult(
  pybot: PyBotState,
  dirty = false,
  pauseReason: string | null = null
): StepResult {
  return {
    executed: false,
    pybot,
    actions: [],
    command: null,
    consoleLines: [],
    debugEvents: [],
    trace: [],
    usage: null,
    dirty,
    logged: false,
    pauseReason,
  };
}

function buildFault(error: PyError, pybot: PyBotState): PyBotFault {
  return {
    kind: error.kind,
    message: error.message,
    line: error.span.line,
    col: error.span.col,
    stack: traceToStackFrames(error.trace),
    memoryKeys: memoryKeySizes(jsonToValue(pybot.memory)),
  };
}

function faultResult(pybot: PyBotState, report: RunReport, error: PyError): StepResult {
  const fault = buildFault(error, pybot);
  return {
    executed: true,
    pybot: { ...pybot, mode: 'FAULT', fault },
    actions: [],
    command: null,
    consoleLines: report.console,
    debugEvents: report.debugEvents,
    trace: report.trace,
    usage: report.usage,
    dirty: true,
    logged: true,
    pauseReason: null,
  };
}

function commandOf(report: RunReport): CommandCall | null {
  if (report.outcome.status !== 'returned' || report.outcome.value.type !== 'command') {
    return null;
  }
  return { verb: report.outcome.value.verb, args: report.outcome.value.args };
}

function isHeartbeatOnly<S extends RunnerGameState>(context: RunContext<S>): boolean {
  return (
    context.fp === context.pybot.lastFingerprint &&
    context.pybot.offlineSeconds <= 0 &&
    context.state.elapsedSeconds >= context.pybot.nextHeartbeatAtSeconds
  );
}

function defaultControlReason(control: 'PAUSE' | 'COMPLETE'): string {
  return control === 'COMPLETE' ? 'Charter complete' : 'Paused by script';
}

function scriptControlOf(memory: PyBotState['memory']): {
  readonly cleanedMemory: PyBotState['memory'];
  readonly paused: boolean;
  readonly pauseReason: string | null;
} {
  const control = memory._control;
  if (control !== 'PAUSE' && control !== 'COMPLETE') {
    return { cleanedMemory: memory, paused: false, pauseReason: null };
  }
  const raw = memory._status;
  const pauseReason =
    typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : defaultControlReason(control);
  return { cleanedMemory: omitKey(memory, '_control'), paused: true, pauseReason };
}

interface CommitPatch {
  readonly report: RunReport;
  readonly nextMemory: PyBotState['memory'];
  readonly paused: boolean;
  readonly acted: boolean;
}

function nextPyBotAfterCommit<S extends RunnerGameState>(
  context: RunContext<S>,
  patch: CommitPatch
): PyBotState {
  const { state, pybot, fp } = context;
  const { report, nextMemory, paused, acted } = patch;
  return {
    ...pybot,
    mode: paused ? 'PAUSED' : pybot.mode,
    memory: nextMemory,
    rng: report.random,
    lastFingerprint: fp,
    lastRunAtSeconds: state.elapsedSeconds,
    nextHeartbeatAtSeconds: state.elapsedSeconds + HEARTBEAT_SECONDS,
    offlineSeconds: 0,
    fault: null,
    counters: {
      runs: pybot.counters.runs + 1,
      commandsSent: pybot.counters.commandsSent + (acted ? 1 : 0),
    },
  };
}

function commitResult<S extends RunnerGameState>(
  context: RunContext<S>,
  report: RunReport,
  actions: readonly PlannedAction[]
): StepResult {
  const { cleanedMemory, paused, pauseReason } = scriptControlOf(valueToJson(report.memory));
  const quiet =
    !paused &&
    isHeartbeatOnly(context) &&
    actions.length === 0 &&
    canonicalJson(cleanedMemory) === canonicalJson(context.pybot.memory) &&
    report.console.length === 0;
  return {
    executed: true,
    pybot: nextPyBotAfterCommit(context, {
      report,
      nextMemory: cleanedMemory,
      paused,
      acted: actions.length > 0,
    }),
    actions,
    command: commandOf(report),
    consoleLines: report.console,
    debugEvents: report.debugEvents,
    trace: report.trace,
    usage: report.usage,
    dirty: !quiet,
    logged: !quiet,
    pauseReason,
  };
}

function runDue<S extends RunnerGameState>(context: RunContext<S>, deps: StepDeps<S>): StepResult {
  const { state, pybot, fp } = context;
  if (isMinigamePhase(state)) {
    const resolved = resolveHostMinigame({
      state,
      pybot,
      fp,
      heartbeatOnly: isHeartbeatOnly(context),
      callable: deps.callable,
      changesState: (action) => !changedNothing(state, applyAll(deps.reduce, state, [action])),
    });
    return {
      executed: true,
      pybot: resolved.pybot,
      actions: resolved.actions,
      command: resolved.command,
      consoleLines: [],
      debugEvents: [],
      trace: [],
      usage: null,
      dirty: resolved.dirty,
      logged: resolved.logged,
      pauseReason: null,
    };
  }
  const input: PlannedRunInput = {
    observation: deps.observe(state),
    runner: { offlineSeconds: pybot.offlineSeconds, runCount: pybot.counters.runs },
    map: knownMapOf(state),
    changesGame: (actions) => !changedNothing(state, applyAll(deps.reduce, state, actions)),
    callable: deps.callable,
    vmOptions: deps.trace === true ? { trace: true } : undefined,
  };
  const { report, actions } = runAndPlan(deps.program, input, jsonToValue(pybot.memory), pybot.rng);
  return report.outcome.status === 'raised'
    ? faultResult(pybot, report, report.outcome.error)
    : commitResult(context, report, actions);
}

/**
 * Evaluate one PyBot runner step (SPEC.md section 4).
 * Pure: returns the updated `PyBotState` and engine actions without mutating inputs.
 */
export function step<S extends RunnerGameState>(
  state: S,
  pybot: PyBotState,
  deps: StepDeps<S>
): StepResult {
  if (pybot.mode !== 'ACTIVE' || state.gamePhase === 'INSTALL_GATE') {
    return noopResult(pybot);
  }
  if (state.gamePhase === 'END_GAME') {
    return noopResult({ ...pybot, mode: 'ENDED' }, true);
  }
  if (state.elapsedSeconds === pybot.lastRunAtSeconds) {
    return noopResult(pybot);
  }
  const fp = fingerprint(state);
  if (!isRunDue(state, pybot, fp)) {
    return noopResult(pybot);
  }
  return runDue({ state, pybot, fp }, deps);
}
