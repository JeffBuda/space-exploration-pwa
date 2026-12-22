import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { checkSource } from '@/pybot/check/check';
import { hostOf } from '@/pybot/host/hostScope';
import { planCommand, type CommandCall } from '@/pybot/host/planCommand';
import type { PlannedRunInput } from '@/pybot/host/runAndPlan';
import {
  jsonToValue,
  knownMapOf,
  memoryKeySizes,
  traceToStackFrames,
  valueToJson,
  type PyBotFault,
  type PyBotState,
} from '@/pybot/runner';
import type { VmOptions } from '@/pybot/vm/debugTypes';
import { errorAt, type PyError } from '@/pybot/vm/errors';
import { runProgramWithOptions, type RunReport } from '@/pybot/vm/run';
import type { Value } from '@/pybot/vm/values';
import {
  activeDebugFrame,
  activeDebugLine,
  countBreakpointEvents,
  EMPTY_DEBUG_RESULT,
  type DebugRunResult,
  type DebugRunStatus,
  type DebugStepOptions,
  type DebugStepOverOptions,
} from './debugTypes';
import { observeIdeState } from './scriptView';

export {
  activeDebugFrame,
  activeDebugLine,
  countBreakpointEvents,
  type DebugRunResult,
  type DebugRunStatus,
  type DebugStepOptions,
  type DebugStepOverOptions,
};

const formatArgs = (args: CommandCall['args']): string =>
  args.map((arg) => (typeof arg === 'string' ? JSON.stringify(arg) : String(arg))).join(', ');

const formatCommand = (cmd: CommandCall): string => `${cmd.verb}(${formatArgs(cmd.args)})`;

const faultFromError = (error: PyError, memory: Value): PyBotFault => ({
  kind: error.kind,
  message: error.message,
  line: error.span.line,
  col: error.span.col,
  stack: traceToStackFrames(error.trace),
  memoryKeys: memoryKeySizes(memory),
});

function buildPlanInput(state: GameState, pybot: PyBotState): PlannedRunInput {
  return {
    observation: observeIdeState(state),
    runner: { offlineSeconds: pybot.offlineSeconds, runCount: pybot.counters.runs },
    map: knownMapOf(state),
    changesGame: (actions) => actions.reduce((acc, a) => gameReducer(acc, a), state) !== state,
    callable: () => true,
  };
}

const fromReport = (
  report: RunReport,
  skipUsed: number,
  patch: Partial<DebugRunResult>
): DebugRunResult => ({
  ...EMPTY_DEBUG_RESULT,
  memoryAfter: valueToJson(report.memory),
  usage: report.usage,
  consoleLines: report.console,
  debugEvents: report.debugEvents,
  logs: report.logs,
  breakpointsSkipped: skipUsed,
  ...patch,
});

const faultResult = (
  report: RunReport,
  error: PyError,
  startMemory: Value,
  skipUsed: number
): DebugRunResult =>
  fromReport(report, skipUsed, {
    status: 'fault',
    memoryAfter: valueToJson(startMemory),
    commandText: 'None',
    fault: faultFromError(error, startMemory),
  });

function completedResult(
  report: RunReport,
  input: PlannedRunInput,
  startMemory: Value,
  skipUsed: number
): DebugRunResult {
  const value = report.outcome.status === 'returned' ? report.outcome.value : null;
  if (value?.type !== 'command') {
    return fromReport(report, skipUsed, { status: 'completed', commandText: 'None' });
  }
  const plan = planCommand(value, input);
  if (!plan.ok) {
    return faultResult(
      report,
      errorAt('CommandRejected', plan.message, value.span),
      startMemory,
      skipUsed
    );
  }
  return fromReport(report, skipUsed, {
    status: 'completed',
    commandText: formatCommand({ verb: value.verb, args: value.args }),
    plannedActions: plan.actions,
  });
}

function runDebugWithOptions(
  source: string,
  state: GameState,
  pybot: PyBotState,
  options: VmOptions
): DebugRunResult {
  const checked = checkSource(source);
  if (!checked.ok) {
    return {
      ...EMPTY_DEBUG_RESULT,
      status: 'check-error',
      memoryAfter: pybot.memory,
      diagnostics: checked.diagnostics,
    };
  }
  const startMemory = jsonToValue(pybot.memory);
  const input = buildPlanInput(state, pybot);
  const report = runProgramWithOptions(checked.program, {
    memory: startMemory,
    random: pybot.rng,
    host: hostOf(input),
    options,
  });
  const skipUsed = options.skipBreakpoints ?? 0;
  if (report.outcome.status === 'paused') {
    const { pause } = report.outcome;
    return fromReport(report, skipUsed, {
      status: 'paused',
      pause,
      selectedFrameIndex: Math.max(0, pause.frames.length - 1),
    });
  }
  return report.outcome.status === 'raised'
    ? faultResult(report, report.outcome.error, startMemory, skipUsed)
    : completedResult(report, input, startMemory, skipUsed);
}

/** Runs in `'ide'` mode until a `breakpoint()` pause, completion, or fault. */
export const startDebugRun = (
  source: string,
  state: GameState,
  pybot: PyBotState,
  skipBreakpoints = 0
): DebugRunResult =>
  runDebugWithOptions(source, state, pybot, { debugMode: 'ide', skipBreakpoints });

/** Pauses before the first executable statement inside `main()`. */
export const debugPauseAtEntry = (
  source: string,
  state: GameState,
  pybot: PyBotState
): DebugRunResult =>
  runDebugWithOptions(source, state, pybot, {
    debugMode: 'ide',
    stepMode: 'step_into',
    stopAfterSteps: 0,
    skipBreakpoints: 0,
  });

function runStepWithRetry(
  source: string,
  state: GameState,
  pybot: PyBotState,
  options: VmOptions
): DebugRunResult {
  const first = runDebugWithOptions(source, state, pybot, options);
  const stuck =
    first.status === 'paused' &&
    first.pause?.reason === 'breakpoint' &&
    first.pause.stepCount === options.stopAfterSteps;
  return stuck
    ? runDebugWithOptions(source, state, pybot, {
        ...options,
        skipBreakpoints: countBreakpointEvents(first.debugEvents),
      })
    : first;
}

/** Steps one statement forward, descending into helper function calls. */
export const debugStepInto = (
  source: string,
  state: GameState,
  pybot: PyBotState,
  options: DebugStepOptions
): DebugRunResult =>
  runStepWithRetry(source, state, pybot, {
    debugMode: 'ide',
    stepMode: 'step_into',
    stopAfterSteps: options.fromBreakpoint === true ? options.stepCount : options.stepCount + 1,
    skipBreakpoints: options.skipBreakpoints ?? 0,
  });

/** Steps to the next statement at or above `options.depth` ("Next Step" / Step Over). */
export const debugStepOver = (
  source: string,
  state: GameState,
  pybot: PyBotState,
  options: DebugStepOverOptions
): DebugRunResult =>
  runStepWithRetry(source, state, pybot, {
    debugMode: 'ide',
    stepMode: 'step_over',
    stopAfterSteps: options.fromBreakpoint === true ? options.stepCount : options.stepCount + 1,
    stepOverDepth: options.depth,
    skipBreakpoints: options.skipBreakpoints ?? 0,
  });

/** Resumes execution past the current breakpoint until the next breakpoint or completion. */
export const debugContinue = (
  source: string,
  state: GameState,
  pybot: PyBotState,
  breakpointsSkipped: number
): DebugRunResult => startDebugRun(source, state, pybot, breakpointsSkipped + 1);
