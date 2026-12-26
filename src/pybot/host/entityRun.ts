import type { Span } from '../ast/nodes';
import { checkSource, type CheckOutcome } from '../check/check';
import type { ScriptTarget } from '../check/names';
import type { VmRunLimits } from '../limits';
import {
  jsonToValue,
  memoryKeySizes,
  traceToStackFrames,
  valueToJson,
  type JsonObject,
  type PyBotFault,
} from '../runner/state';
import type { DebugEvent, DebugPause, ProbeLogLine, VmOptions } from '../vm/debugTypes';
import { errorAt, type PyError } from '../vm/errors';
import type { InstructionRecord } from '../vm/instructionTrace';
import type { RandomState } from '../vm/random/mersenne';
import { runProgramWithOptions, type RunReport, type Usage } from '../vm/run';
import type { Host } from '../vm/state';
import type { Value } from '../vm/values';

const ZERO_SPAN: Span = Object.freeze({ line: 1, col: 1, endLine: 1, endCol: 1 });

const ZERO_USAGE: Usage = Object.freeze({
  instructions: 0,
  allocations: 0,
  copied: 0,
  peakStack: 0,
  memoryBytes: 0,
});

/** Persistent per-entity VM state passed into one turn evaluation. */
export interface EntityRunState {
  readonly memory: JsonObject;
  readonly rng: RandomState;
}

/** Pure result of executing one entity script turn. */
export interface EntityRunResult<Command> {
  readonly ok: boolean;
  readonly command: Command | null;
  readonly memory: JsonObject;
  readonly rng: RandomState;
  readonly logs: readonly ProbeLogLine[];
  readonly debugEvents: readonly DebugEvent[];
  /** The run's instruction trace; empty unless the caller set `VmOptions.trace`. */
  readonly trace: readonly InstructionRecord[];
  readonly usage: Usage;
  readonly fault: PyBotFault | null;
  readonly pause?: DebugPause;
}

export type CommandValue = Extract<Value, { readonly type: 'command' }>;

/** What differs between the entities that run a script turn: who they are, what they may return, and their host. */
export interface EntityRunSpec<Command> {
  readonly target: ScriptTarget;
  /** Plural noun for the refusal text, such as `Probes`. */
  readonly label: string;
  readonly limits: VmRunLimits;
  readonly host: Host;
  readonly parseCommand: (command: CommandValue) => Command | 'rejected';
}

function parseReturn<Command>(
  value: Value,
  parseCommand: EntityRunSpec<Command>['parseCommand']
): Command | null | 'rejected' {
  if (value.type === 'None') {
    return null;
  }
  return value.type === 'command' ? parseCommand(value) : 'rejected';
}

function faultFromError(error: PyError, startMemory: JsonObject): PyBotFault {
  return {
    kind: error.kind,
    message: error.message,
    line: error.span.line,
    col: error.span.col,
    stack: traceToStackFrames(error.trace),
    memoryKeys: memoryKeySizes(jsonToValue(startMemory)),
  };
}

function faultFromCheck(
  checked: Extract<CheckOutcome, { readonly ok: false }>,
  startMemory: JsonObject
): PyBotFault {
  const first = checked.diagnostics.at(0);
  return {
    kind: 'SyntaxError',
    message: first === undefined ? 'Script failed static check' : first.message,
    line: first === undefined ? 1 : first.span.line,
    col: first === undefined ? 1 : first.span.col,
    stack: [],
    memoryKeys: memoryKeySizes(jsonToValue(startMemory)),
  };
}

function failedResult<Command>(
  report: RunReport,
  startState: EntityRunState,
  error: PyError
): EntityRunResult<Command> {
  return {
    ok: false,
    command: null,
    memory: startState.memory,
    rng: startState.rng,
    logs: report.logs,
    debugEvents: report.debugEvents,
    trace: report.trace,
    usage: report.usage,
    fault: faultFromError(error, startState.memory),
  };
}

function rejectedCommandError(label: string, value: Value): PyError {
  const span = value.type === 'command' ? value.span : ZERO_SPAN;
  const verb = value.type === 'command' ? value.verb : value.type;
  return errorAt('CommandRejected', `${label} cannot execute '${verb}'`, span);
}

function succeededResult<Command>(
  report: RunReport,
  command: Command | null,
  pause?: DebugPause
): EntityRunResult<Command> {
  const base = {
    ok: true,
    command,
    memory: valueToJson(report.memory),
    rng: report.random,
    logs: report.logs,
    debugEvents: report.debugEvents,
    trace: report.trace,
    usage: report.usage,
    fault: null,
  };
  return pause === undefined ? base : { ...base, pause };
}

function buildResult<Command>(
  spec: EntityRunSpec<Command>,
  report: RunReport,
  startState: EntityRunState
): EntityRunResult<Command> {
  if (report.outcome.status === 'raised') {
    return failedResult(report, startState, report.outcome.error);
  }
  if (report.outcome.status === 'paused') {
    return succeededResult<Command>(report, null, report.outcome.pause);
  }
  const command = parseReturn(report.outcome.value, spec.parseCommand);
  return command === 'rejected'
    ? failedResult(report, startState, rejectedCommandError(spec.label, report.outcome.value))
    : succeededResult(report, command);
}

/**
 * Pure entry point for one entity script turn: Check under the entity's target, run under its limits against its
 * fog-projected host, then read the returned value as one of its commands or as nothing. A refusal by Check, a
 * raised error and a rejected command all come back as a fault, never as an exception.
 */
export function runEntityScript<Command>(
  spec: EntityRunSpec<Command>,
  source: string,
  state: EntityRunState,
  options?: VmOptions
): EntityRunResult<Command> {
  const checked = checkSource(source, { target: spec.target });
  if (!checked.ok) {
    return {
      ok: false,
      command: null,
      memory: state.memory,
      rng: state.rng,
      logs: [],
      debugEvents: [],
      trace: [],
      usage: ZERO_USAGE,
      fault: faultFromCheck(checked, state.memory),
    };
  }
  const report = runProgramWithOptions(checked.program, {
    random: state.rng,
    memory: jsonToValue(state.memory),
    host: spec.host,
    options: { ...options, limits: { ...spec.limits, ...options?.limits } },
  });
  return buildResult(spec, report, state);
}
