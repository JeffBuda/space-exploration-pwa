import type { Span } from '../ast/nodes';
import { sortedBy } from '../check/order';
import type { DebugEvent, DebugFrame, DebugLocal, DebugPause } from './debugTypes';
import { errorAt } from './errors';
import { memoryByteSize } from './memory';
import { reprValue } from './repr';
import { done, failure, pausedStep, type Step, type VmState } from './state';
import type { Frame } from './trace';
import { NONE, typeName, type Value } from './values';
import { arityFault } from './verbs';

const MAX_REPR_CHARS = 200;
const CODE_VALUE_TYPES: readonly Value['type'][] = Object.freeze([
  'function',
  'lambda',
  'builtin',
  'module',
]);

function safeRepr(value: Value): string {
  const text = reprValue(value) ?? `<${typeName(value)}>`;
  return text.length > MAX_REPR_CHARS ? `${text.slice(0, MAX_REPR_CHARS)}...` : text;
}

function compareLocalNames(first: DebugLocal, second: DebugLocal): number {
  if (first.name < second.name) {
    return -1;
  }
  return first.name > second.name ? 1 : 0;
}

function captureLocals(values: ReadonlyMap<string, Value>): readonly DebugLocal[] {
  const locals = [...values].map(([name, value]: readonly [string, Value]): DebugLocal => ({
    name,
    typeName: typeName(value),
    repr: safeRepr(value),
  }));
  return sortedBy(locals, compareLocalNames);
}

function captureGlobals(module: ReadonlyMap<string, Value>): readonly DebugLocal[] {
  const data = [...module].filter(
    ([, value]: readonly [string, Value]) => !CODE_VALUE_TYPES.includes(value.type)
  );
  return captureLocals(new Map(data));
}

function frameSnapshot(
  frame: Frame,
  isInnermost: boolean,
  span: Span,
  currentLocals: ReadonlyMap<string, Value>
): DebugFrame {
  const at = isInnermost ? span : frame.at;
  const values = isInnermost ? currentLocals : (frame.locals ?? new Map<string, Value>());
  return {
    name: frame.name,
    line: at.line,
    col: at.col,
    locals: captureLocals(values),
  };
}

/** Captures the active call stack and locals for a PyBotIDE debugger pause. */
export function capturePause(state: VmState, reason: DebugPause['reason'], span: Span): DebugPause {
  const lastIndex = state.frames.length - 1;
  const frames = state.frames.map((frame, index) =>
    frameSnapshot(frame, index === lastIndex, span, state.scope.values)
  );
  return {
    reason,
    line: span.line,
    col: span.col,
    stepCount: state.stepsExecuted,
    breakpointsHit: state.breakpointsHit,
    frames,
    globals: captureGlobals(state.module),
  };
}

function isSteppableUserFrame(state: VmState): boolean {
  return state.debugMode === 'ide' && state.frames.length > 0 && state.scope.home !== 'pybot';
}

/** True when the VM should pause before executing the next user statement in `'ide'` mode. */
export function shouldPauseBeforeStep(state: VmState): boolean {
  if (!isSteppableUserFrame(state)) {
    return false;
  }
  const { stepMode, stopAfterSteps, stepOverDepth } = state.debugConfig;
  if (stepMode === 'run' || stopAfterSteps === undefined || state.stepsExecuted < stopAfterSteps) {
    return false;
  }
  return stepMode === 'step_into' || state.frames.length <= (stepOverDepth ?? state.frames.length);
}

/** What reaching a statement does: the state with any line-breakpoint hit counted, and the pause if it must stop. */
export interface StatementGate {
  readonly state: VmState;
  readonly pause: DebugPause | undefined;
}

/** Decides, before a user statement runs, whether a marked line or a debugger step stops the run here. */
export function gateStatement(state: VmState, span: Span): StatementGate {
  const marked = isSteppableUserFrame(state) && state.debugConfig.breakLines.includes(span.line);
  const counted = marked ? { ...state, breakpointsHit: state.breakpointsHit + 1 } : state;
  if (marked && counted.breakpointsHit > counted.debugConfig.skipBreakpoints) {
    return { state: counted, pause: capturePause(counted, 'line', span) };
  }
  return shouldPauseBeforeStep(counted)
    ? { state: counted, pause: capturePause(counted, 'step', span) }
    : { state: counted, pause: undefined };
}

function appendEvent(state: VmState, event: DebugEvent): VmState {
  return { ...state, debugEvents: [...state.debugEvents, event] };
}

function runBreakpoint(state: VmState, args: readonly Value[], span: Span): Step<Value> {
  const arity = arityFault('breakpoint', 0, args.length, span);
  if (arity !== undefined) {
    return failure(state, arity);
  }
  const event: DebugEvent = { kind: 'breakpoint', line: span.line, col: span.col };
  const breakpointsHit = state.breakpointsHit + 1;
  const next: VmState = { ...appendEvent(state, event), breakpointsHit };
  if (next.debugMode === 'ide' && breakpointsHit > next.debugConfig.skipBreakpoints) {
    return pausedStep(next, capturePause(next, 'breakpoint', span));
  }
  return done(next, NONE);
}

function runWatch(state: VmState, args: readonly Value[], span: Span): Step<Value> {
  const arity = arityFault('watch', 1, args.length, span);
  if (arity !== undefined) {
    return failure(state, arity);
  }
  const event: DebugEvent = {
    kind: 'watch',
    line: span.line,
    col: span.col,
    valueRepr: safeRepr(args[0]),
  };
  return done(appendEvent(state, event), NONE);
}

function runDumpMemory(state: VmState, args: readonly Value[], span: Span): Step<Value> {
  const arity = arityFault('dump_memory', 0, args.length, span);
  if (arity !== undefined) {
    return failure(state, arity);
  }
  const event: DebugEvent = {
    kind: 'dump_memory',
    line: span.line,
    col: span.col,
    memoryBytes: memoryByteSize(state.memory, span),
  };
  return done(appendEvent(state, event), NONE);
}

/** Dispatches `pybot.v1.debug.{breakpoint,watch,dump_memory}` in `'noop'` or `'ide'` mode. */
export function callDebugFn(
  state: VmState,
  name: string,
  args: readonly Value[],
  span: Span
): Step<Value> {
  if (name === 'pybot.v1.debug.breakpoint') {
    return runBreakpoint(state, args, span);
  }
  if (name === 'pybot.v1.debug.watch') {
    return runWatch(state, args, span);
  }
  if (name === 'pybot.v1.debug.dump_memory') {
    return runDumpMemory(state, args, span);
  }
  return failure(state, errorAt('NameError', `name '${name}' is not defined`, span));
}
