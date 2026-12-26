import type { CheckedProgram } from '../check/check';
import type { Span } from '../ast/nodes';
import { positionalArgs } from './arguments';
import { callFunction } from './calls';
import {
  resolveDebugConfig,
  resolveLimits,
  type DebugEvent,
  type DebugPause,
  type ProbeLogLine,
  type VmOptions,
} from './debugTypes';
import { errorAt, type PyError } from './errors';
import { evalExpr } from './expressions';
import { EMPTY_TRACE, finishTrace, type InstructionRecord } from './instructionTrace';
import { emptyMemory, memoryByteSize } from './memory';
import { seededRandom, type RandomState } from './random/mersenne';
import { runBlock } from './statements';
import type { Host, Step, VmState } from './state';
import { attachTrace } from './trace';
import type { Value } from './values';

/** How one run ended: `main()` returned, faulted, or paused for the PyBotIDE debugger. */
export type RunOutcome =
  | { readonly status: 'returned'; readonly value: Value }
  | { readonly status: 'raised'; readonly error: PyError }
  | { readonly status: 'paused'; readonly pause: DebugPause };

/** What a run spent, plus peak call-stack depth and final memory size in UTF-8 JSON bytes. */
export interface Usage {
  readonly instructions: number;
  readonly allocations: number;
  readonly copied: number;
  readonly peakStack: number;
  readonly memoryBytes: number;
}

/**
 * A run's outcome with what it left behind. Console, probe logs, and debug events are kept whether the run returned,
 * paused, or raised. `random` and `memory` keep writes after a return or pause; after a fault they roll back (PB-031).
 */
export interface RunReport {
  readonly outcome: RunOutcome;
  readonly console: readonly string[];
  readonly logs: readonly ProbeLogLine[];
  readonly debugEvents: readonly DebugEvent[];
  /** Every metered charge in order, up to the fault or return. Empty unless the run set `VmOptions.trace`. */
  readonly trace: readonly InstructionRecord[];
  readonly random: RandomState;
  readonly memory: Value;
  readonly usage: Usage;
}

/** Named configuration for running a program with custom VM options (limits, debugger mode, stepping). */
export interface RunConfig {
  readonly random?: RandomState;
  readonly memory?: Value;
  readonly host?: Host;
  readonly options?: VmOptions;
}

/**
 * Runs a program with the host's return contract (None or command) and optional VM configuration (debugMode, limits,
 * stepping). Any other return value becomes a ReturnTypeError and rolls the run back.
 */
export function runProgramWithOptions(program: CheckedProgram, config: RunConfig = {}): RunReport {
  const random = config.random ?? seededRandom(0);
  const memory = config.memory ?? emptyMemory();
  const report = runWithOptions(program, { ...config, random, memory });
  const returnsNothingOrCommand =
    report.outcome.status === 'returned' &&
    (report.outcome.value.type === 'None' || report.outcome.value.type === 'command');
  return report.outcome.status === 'returned' && !returnsNothingOrCommand
    ? faultedReport(
        report,
        errorAt('ReturnTypeError', 'main() must return a command or None', program.module.span),
        random,
        memory
      )
    : report;
}

/**
 * The host's run contract (SPEC.md section 2): the top level once, then `main()` with no arguments.
 */
export function runProgram(
  program: CheckedProgram,
  random: RandomState = seededRandom(0),
  memory: Value = emptyMemory(),
  host?: Host
): RunReport {
  return runProgramWithOptions(program, { random, memory, host });
}

/** The raw outcome of a run, with no return contract; the tests and goldens read values through it. */
export function evaluateMain(program: CheckedProgram): RunOutcome {
  return runWithConsole(program).outcome;
}

function initialState(config: RunConfig, random: RandomState, memory: Value): VmState {
  const globals = new Map<string, Value>();
  const { host, options } = config;
  return {
    hosted:
      host === undefined
        ? undefined
        : {
            scope: host.global,
            built: new Set<string>(),
            query: host.query,
            probe: host.probe,
            freighter: host.freighter,
            accepts: host.accepts,
          },
    instructions: 0,
    allocations: 0,
    copied: 0,
    peakStack: 0,
    limits: resolveLimits(options?.limits),
    memory,
    importedState: new Map<string, string>(),
    console: [],
    probeLogs: [],
    debugMode: options?.debugMode ?? 'noop',
    debugConfig: resolveDebugConfig(options),
    debugEvents: [],
    ...(options?.trace === true ? { trace: EMPTY_TRACE } : {}),
    stepsExecuted: 0,
    breakpointsHit: 0,
    random,
    frames: [],
    scope: { values: globals, locals: null },
    module: globals,
    runBlock,
    evaluate: evalExpr,
  };
}

/** Raw run with optional VM configuration (debugMode, limits, stepping) and no return-type contract. */
export function runWithOptions(program: CheckedProgram, config: RunConfig = {}): RunReport {
  const random = config.random ?? seededRandom(0);
  const memory = config.memory ?? emptyMemory();
  const start = initialState(config, random, memory);
  const top = runBlock(start, program.module.body);
  if (top.tag === 'fault') {
    return reportOf(raised(top.error), top.state, random, memory);
  }
  if (top.tag === 'paused') {
    return reportOf({ status: 'paused', pause: top.pause }, top.state, random, memory);
  }
  return callMain(top.state, program.module.span, random, memory);
}

/**
 * The raw run, with no return contract. Console, logs, and debug events are kept whatever happens; the generator and
 * memory are kept on return or pause and rolled back on fault (SPEC.md section 6).
 */
export function runWithConsole(
  program: CheckedProgram,
  random: RandomState = seededRandom(0),
  memory: Value = emptyMemory(),
  host?: Host
): RunReport {
  return runWithOptions(program, { random, memory, host });
}

function outcomeOf(called: Step<Value>): RunOutcome {
  if (called.ok) {
    return { status: 'returned', value: called.value };
  }
  return 'paused' in called ? { status: 'paused', pause: called.paused } : raised(called.error);
}

function callMain(state: VmState, span: Span, random: RandomState, memory: Value): RunReport {
  const main = state.module.get('main');
  if (main?.type !== 'function') {
    return reportOf(
      raised(errorAt('NameError', "name 'main' is not defined", span)),
      state,
      random,
      memory
    );
  }
  const called = callFunction(state, main, positionalArgs([]), main.definition.span);
  return reportOf(outcomeOf(called), called.state, random, memory);
}

/** Keeps the run's writes after a return or pause, and rolls back to the starting state after a fault (PB-031). */
function reportOf(
  outcome: RunOutcome,
  state: VmState,
  started: RandomState,
  startMemory: Value
): RunReport {
  const keepWrites = outcome.status !== 'raised';
  const finalMemory = keepWrites ? state.memory : startMemory;
  return {
    outcome,
    console: state.console,
    logs: state.probeLogs,
    debugEvents: state.debugEvents,
    trace: finishTrace(state.trace),
    random: keepWrites ? state.random : started,
    memory: finalMemory,
    usage: {
      instructions: state.instructions,
      allocations: state.allocations,
      copied: state.copied,
      peakStack: state.peakStack,
      memoryBytes: memoryByteSize(finalMemory),
    },
  };
}

function faultedReport(
  report: RunReport,
  error: PyError,
  started: RandomState,
  startMemory: Value
): RunReport {
  return {
    ...report,
    outcome: raised(error),
    random: started,
    memory: startMemory,
    usage: { ...report.usage, memoryBytes: memoryByteSize(startMemory) },
  };
}

function raised(error: PyError): RunOutcome {
  return { status: 'raised', error: attachTrace([], error) };
}
