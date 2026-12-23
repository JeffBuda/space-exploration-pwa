import type { Span } from '../ast/nodes';
import { checkSource, type CheckOutcome } from '../check/check';
import { PROBE_VM_LIMITS } from '../limits';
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
import type { RandomState } from '../vm/random/mersenne';
import { runProgramWithOptions, type RunReport, type Usage } from '../vm/run';
import type { Value } from '../vm/values';
import {
  probeApiOf,
  probeHostOf,
  type ProbeBodySnapshot,
  type ProbeEdgeSnapshot,
  type ProbeHostContext,
} from './probeRecords';

export {
  probeApiOf,
  probeHostOf,
  type ProbeBodySnapshot,
  type ProbeEdgeSnapshot,
  type ProbeHostContext,
};

const ZERO_SPAN: Span = Object.freeze({ line: 1, col: 1, endLine: 1, endCol: 1 });

const ZERO_USAGE: Usage = Object.freeze({
  instructions: 0,
  allocations: 0,
  copied: 0,
  peakStack: 0,
  memoryBytes: 0,
});

/** Persistent per-probe VM state passed into one turn evaluation. */
export interface ProbeRunState {
  readonly memory: JsonObject;
  readonly rng: RandomState;
}

/** Action command returned by a probe script's `main()`. */
export type ProbeCommand =
  | { readonly kind: 'scan_system' }
  | { readonly kind: 'scan_body'; readonly bodyId: string }
  | { readonly kind: 'catalog_elements' }
  | { readonly kind: 'next_hop_toward'; readonly bearing: string };

/** Pure result of executing one probe script turn. */
export interface ProbeScriptRunResult {
  readonly ok: boolean;
  readonly command: ProbeCommand | null;
  readonly memory: JsonObject;
  readonly rng: RandomState;
  readonly logs: readonly ProbeLogLine[];
  readonly debugEvents: readonly DebugEvent[];
  readonly usage: Usage;
  readonly fault: PyBotFault | null;
  readonly pause?: DebugPause;
}

type CommandValue = Extract<Value, { readonly type: 'command' }>;

function parseArgProbeCommand(verb: string, arg: unknown): ProbeCommand | 'rejected' {
  if (typeof arg !== 'string') {
    return 'rejected';
  }
  if (verb === 'scan_body') {
    return { kind: 'scan_body', bodyId: arg };
  }
  return verb === 'next_hop_toward' ? { kind: 'next_hop_toward', bearing: arg } : 'rejected';
}

function parseCommandValue(cmd: CommandValue): ProbeCommand | 'rejected' {
  if (cmd.verb === 'scan_system' && cmd.args.length === 0) {
    return { kind: 'scan_system' };
  }
  if (cmd.verb === 'catalog_elements' && cmd.args.length === 0) {
    return { kind: 'catalog_elements' };
  }
  return parseArgProbeCommand(cmd.verb, cmd.args[0]);
}

function parseProbeCommand(value: Value): ProbeCommand | null | 'rejected' {
  if (value.type === 'None') {
    return null;
  }
  return value.type === 'command' ? parseCommandValue(value) : 'rejected';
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

function failedResult(
  report: RunReport,
  startState: ProbeRunState,
  error: PyError
): ProbeScriptRunResult {
  return {
    ok: false,
    command: null,
    memory: startState.memory,
    rng: startState.rng,
    logs: report.logs,
    debugEvents: report.debugEvents,
    usage: report.usage,
    fault: faultFromError(error, startState.memory),
  };
}

function rejectedCommandError(value: Value): PyError {
  const span = value.type === 'command' ? value.span : ZERO_SPAN;
  const verb = value.type === 'command' ? value.verb : value.type;
  return errorAt('CommandRejected', `Probes cannot execute '${verb}'`, span);
}

function buildResult(report: RunReport, startState: ProbeRunState): ProbeScriptRunResult {
  if (report.outcome.status === 'raised') {
    return failedResult(report, startState, report.outcome.error);
  }
  if (report.outcome.status === 'paused') {
    return {
      ok: true,
      command: null,
      memory: valueToJson(report.memory),
      rng: report.random,
      logs: report.logs,
      debugEvents: report.debugEvents,
      usage: report.usage,
      fault: null,
      pause: report.outcome.pause,
    };
  }
  const command = parseProbeCommand(report.outcome.value);
  if (command === 'rejected') {
    return failedResult(report, startState, rejectedCommandError(report.outcome.value));
  }
  return {
    ok: true,
    command,
    memory: valueToJson(report.memory),
    rng: report.random,
    logs: report.logs,
    debugEvents: report.debugEvents,
    usage: report.usage,
    fault: null,
  };
}

/**
 * Pure entry point for executing one Recon Probe script turn under `PROBE_VM_LIMITS` (2,000 instructions,
 * 64 call frames, 10,000 allocations, 64 KB JSON memory) with strict fog-of-war non-leakage.
 */
export function runProbeScript(
  context: ProbeHostContext,
  source: string,
  state: ProbeRunState,
  options?: VmOptions
): ProbeScriptRunResult {
  const checked = checkSource(source, { target: 'probe' });
  if (!checked.ok) {
    return {
      ok: false,
      command: null,
      memory: state.memory,
      rng: state.rng,
      logs: [],
      debugEvents: [],
      usage: ZERO_USAGE,
      fault: faultFromCheck(checked, state.memory),
    };
  }
  const limits = { ...PROBE_VM_LIMITS, ...options?.limits };
  const report = runProgramWithOptions(checked.program, {
    random: state.rng,
    memory: jsonToValue(state.memory),
    host: probeHostOf(context),
    options: { ...options, limits },
  });
  return buildResult(report, state);
}
