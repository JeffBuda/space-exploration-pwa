import type { Expression, Statement } from '../ast/nodes';
import type { VmRunLimits } from '../limits';
import type { CommandArg } from '../verbs/table';
import type { DebugConfig, DebugEvent, DebugMode, DebugPause, ProbeLogLine } from './debugTypes';
import type { PyError } from './errors';
import type { TraceLog } from './instructionTrace';
import type { RandomState } from './random/mersenne';
import { attachTrace, type Frame } from './trace';
import type { Value } from './values';

/**
 * Names visible to one frame. `locals` is null at module level, where every name is a global; inside a def it is
 * the set of names the def binds, so a read of one of them before its assignment is UnboundLocalError.
 */
export interface Scope {
  readonly values: ReadonlyMap<string, Value>;
  readonly locals: ReadonlySet<string> | null;
  /** Set in a helper-library frame: its global names are the library's, not the script's (PB-144). */
  readonly home?: 'pybot';
}

/** A host global by name: its value, or undefined when the host has no global of that name (S3-1). */
export type HostScope = (name: string) => Value | undefined;

/** A native query's answer (S3-3). The VM has checked the name and the arguments, which are all str. */
export type QueryRunner = (name: string, args: readonly string[]) => Value;

/** Fog-safe host bindings for Phase 1 probe virtual libraries (the internal `host` root: telemetry, sensors, nav). */
export interface ProbeHostApi {
  readonly pingStatus: () => Value;
  readonly remainingRange: () => Value;
  readonly visitedSystems: () => Value;
  readonly currentNode: () => Value;
  readonly knownBodies: () => Value;
  readonly availableBearings: () => Value;
  readonly canAffordHop: (edgeId: string) => Value;
}

/** Fog-safe host bindings for Freighter Bot scripts (the internal `host.freighter` service). */
export interface FreighterHostApi {
  readonly here: () => Value;
  readonly cargo: () => Value;
  readonly lanes: () => Value;
  readonly quote: (symbol: string) => Value;
  readonly held: (symbol: string) => Value;
  readonly freeSpace: () => Value;
  readonly secondsTo: (nodeId: string) => Value;
}

/** Whether the host would accept a command value if the script returned it now (`is_legal_action`, API.md section 3). */
export type CommandAcceptor = (verb: string, args: readonly CommandArg[]) => boolean;

/** What the host gives one run: its globals, its native queries, and optional probe or freighter host bindings. */
export interface Host {
  readonly global: HostScope;
  readonly query: QueryRunner;
  readonly probe?: ProbeHostApi;
  readonly freighter?: FreighterHostApi;
  readonly accepts?: CommandAcceptor;
}

/** The host globals of one run: the scope, and the names already built this run, each charged once (SPEC.md section 9). */
export interface HostedGlobals {
  readonly scope: HostScope;
  readonly built: ReadonlySet<string>;
  readonly query: QueryRunner;
  readonly probe?: ProbeHostApi;
  readonly freighter?: FreighterHostApi;
  readonly accepts?: CommandAcceptor;
}

export interface VmState {
  /** The host's globals. Absent in a run that has no host, such as the VM's own tests. */
  readonly hosted?: HostedGlobals;
  readonly instructions: number;
  readonly allocations: number;
  /** Elements copied by collection updates so far (PB-127). */
  readonly copied: number;
  /** Peak call-stack depth reached during this run. */
  readonly peakStack: number;
  /** Per-entity resource limits enforced during this run. */
  readonly limits: VmRunLimits;
  /** Persistent JSON-compatible memory dict owned by this entity. */
  readonly memory: Value;
  /** Explicitly imported state names: local script name -> canonical host state key (`ship`, `memory`, etc.). */
  readonly importedState: ReadonlyMap<string, string>;
  /** The generator's state (S2-5): drawn from by the random functions, kept on return and restored on a fault. */
  readonly random: RandomState;
  /** The printed lines kept so far (LANGUAGE.md section 5). They survive a fault: a print before an error is still shown. */
  readonly console: readonly string[];
  /** Probe log lines emitted via `pybot.v1.probe.log`. Kept on return, pause, and fault. */
  readonly probeLogs: readonly ProbeLogLine[];
  /** Debugger mode (`'noop'` in-game, `'ide'` in PyBotIDE). */
  readonly debugMode: DebugMode;
  readonly debugConfig: DebugConfig;
  /** Structured trace events recorded by `pybot.v1.debug.*` hooks. */
  readonly debugEvents: readonly DebugEvent[];
  /** The metered charges so far. Absent unless the run asked for an instruction trace (`VmOptions.trace`). */
  readonly trace?: TraceLog;
  readonly stepsExecuted: number;
  readonly breakpointsHit: number;
  /** The active def calls, outermost first. Its length is the call depth (LANGUAGE.md section 4). */
  readonly frames: readonly Frame[];
  readonly scope: Scope;
  /** The module's names, which every def reads as globals. Kept equal to `scope.values` at module level. */
  readonly module: ReadonlyMap<string, Value>;
  /** Runs a statement list. Injected by the composition root so calls and statements do not import each other. */
  readonly runBlock: BlockRunner;
  /** Evaluates an expression. Injected for the same reason, so the modules that evaluate parts of a call do not form a cycle. */
  readonly evaluate: ExprEvaluator;
}

export type ExprEvaluator = (state: VmState, node: Expression) => Step<Value>;

export type BlockRunner = (state: VmState, body: readonly Statement[]) => Flow;

/**
 * An expression step: a value and the state after it, a fault, or an IDE debugger pause.
 * Faults are values, never thrown (PB-115).
 */
export type Step<T> =
  | { readonly ok: true; readonly value: T; readonly state: VmState }
  | { readonly ok: false; readonly error: PyError; readonly state: VmState }
  | { readonly ok: false; readonly paused: DebugPause; readonly state: VmState };

/**
 * The outcome of a statement. `next`, `break` and `continue` keep running the enclosing block or loop; `return`
 * leaves the def; `paused` suspends for the IDE debugger; `fault` stops the run.
 */
export type Flow =
  | { readonly tag: 'next' | 'break' | 'continue'; readonly state: VmState }
  | { readonly tag: 'return'; readonly value: Value; readonly state: VmState }
  | { readonly tag: 'paused'; readonly pause: DebugPause; readonly state: VmState }
  | { readonly tag: 'fault'; readonly error: PyError; readonly state: VmState };

export function done<T>(state: VmState, value: T): Step<T> {
  return { ok: true, value, state };
}

export function failure(state: VmState, error: PyError): Step<never> {
  return { ok: false, error: attachTrace(state.frames, error), state };
}

export function pausedStep(state: VmState, pause: DebugPause): Step<never> {
  return { ok: false, paused: pause, state };
}

/** A fault flow: the error and the state it stopped in. */
export function faulted(state: VmState, error: PyError): Flow {
  return { tag: 'fault', error: attachTrace(state.frames, error), state };
}

/** Converts a failed or paused Step into its matching Flow. */
export function stepToFlow(step: Extract<Step<never>, { readonly ok: false }>): Flow {
  return 'paused' in step
    ? { tag: 'paused', pause: step.paused, state: step.state }
    : faulted(step.state, step.error);
}

/** Carries a step into the next flow, or turns its fault/pause into the flow's fault/pause. */
export function continueWith<T>(step: Step<T>, next: (state: VmState, value: T) => Flow): Flow {
  return step.ok ? next(step.state, step.value) : stepToFlow(step);
}
