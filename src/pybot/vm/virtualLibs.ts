import { lookup } from '../../lib/records';
import type { Span } from '../ast/nodes';
import { PYBOT_LIMITS } from '../limits';
import { callDebugFn } from './debugOps';
import type { ProbeLogLevel } from './debugTypes';
import { errorAt } from './errors';
import { done, failure, type ProbeHostApi, type Step, type VmState } from './state';
import { commandValue, NONE, typeName, type Value } from './values';
import { arityFault } from './verbs';

const VIRTUAL_PREFIXES: readonly string[] = Object.freeze([
  'host.telemetry.',
  'host.sensors.',
  'host.nav.',
  'host.log.',
  'pybot.v1.debug.',
]);

const LOG_LEVELS: readonly ProbeLogLevel[] = Object.freeze(['info', 'warn', 'error', 'debug']);

interface StrArgSpec {
  readonly fnName: string;
  readonly param: string;
}

export function isVirtualLibFn(name: string): boolean {
  return VIRTUAL_PREFIXES.some((prefix) => name.startsWith(prefix));
}

function requireStrArg(state: VmState, spec: StrArgSpec, value: Value, span: Span): Step<string> {
  return value.type === 'str'
    ? done(state, value.value)
    : failure(
        state,
        errorAt(
          'TypeError',
          `${spec.fnName}() argument '${spec.param}' must be str, not ${typeName(value)}`,
          span
        )
      );
}

function requireProbeHost(state: VmState, fnName: string, span: Span): Step<ProbeHostApi> {
  const probe = state.hosted?.probe;
  return probe === undefined
    ? failure(state, errorAt('NotYetSupported', `${fnName}() needs a probe host`, span))
    : done(state, probe);
}

function callZeroArgProbe(
  state: VmState,
  fnName: string,
  args: readonly Value[],
  span: Span
): Step<Value> {
  const arity = arityFault(fnName, 0, args.length, span);
  if (arity !== undefined) {
    return failure(state, arity);
  }
  const host = requireProbeHost(state, fnName, span);
  if (!host.ok) {
    return host;
  }
  const readers: Readonly<Record<string, () => Value>> = {
    ping_status: host.value.pingStatus,
    remaining_range: host.value.remainingRange,
    visited_systems: host.value.visitedSystems,
    current_node: host.value.currentNode,
    known_bodies: host.value.knownBodies,
    available_bearings: host.value.availableBearings,
  };
  const read = lookup(readers, fnName);
  return read === undefined
    ? failure(state, errorAt('NameError', `name '${fnName}' is not defined`, span))
    : done(state, read());
}

function callOneStrCommand(
  state: VmState,
  spec: StrArgSpec,
  args: readonly Value[],
  span: Span
): Step<Value> {
  const arity = arityFault(spec.fnName, 1, args.length, span);
  if (arity !== undefined) {
    return failure(state, arity);
  }
  const checked = requireStrArg(state, spec, args[0], span);
  return checked.ok ? done(state, commandValue(spec.fnName, [checked.value], span)) : checked;
}

function callZeroArgCommand(
  state: VmState,
  verb: string,
  args: readonly Value[],
  span: Span
): Step<Value> {
  const arity = arityFault(verb, 0, args.length, span);
  return arity === undefined ? done(state, commandValue(verb, [], span)) : failure(state, arity);
}

function callCanAffordHop(state: VmState, args: readonly Value[], span: Span): Step<Value> {
  const arity = arityFault('can_afford_hop', 1, args.length, span);
  if (arity !== undefined) {
    return failure(state, arity);
  }
  const edge = requireStrArg(state, { fnName: 'can_afford_hop', param: 'edge_id' }, args[0], span);
  if (!edge.ok) {
    return edge;
  }
  const host = requireProbeHost(state, 'can_afford_hop', span);
  return host.ok ? done(state, host.value.canAffordHop(edge.value)) : host;
}

function parseLogLevel(raw: string): ProbeLogLevel | undefined {
  return LOG_LEVELS.find((level) => level === raw);
}

function callLogEmit(state: VmState, args: readonly Value[], span: Span): Step<Value> {
  if (args.length < 1 || args.length > 2) {
    return failure(
      state,
      errorAt(
        'TypeError',
        `emit() takes 1 or 2 positional arguments but ${args.length} were given`,
        span
      )
    );
  }
  const message = requireStrArg(state, { fnName: 'emit', param: 'message' }, args[0], span);
  if (!message.ok) {
    return message;
  }
  const levelStep =
    args.length === 2
      ? requireStrArg(state, { fnName: 'emit', param: 'level' }, args[1], span)
      : done(state, 'info');
  if (!levelStep.ok) {
    return levelStep;
  }
  const level = parseLogLevel(levelStep.value);
  if (level === undefined) {
    return failure(state, errorAt('ValueError', `invalid log level '${levelStep.value}'`, span));
  }
  if (state.probeLogs.length >= state.limits.logLines) {
    return done(state, NONE);
  }
  const entry = {
    message: message.value.slice(0, PYBOT_LIMITS.printLineChars),
    level,
    line: scriptSpanOf(state, span).line,
  };
  return done({ ...state, probeLogs: [...state.probeLogs, entry] }, NONE);
}

/** A helper-library frame's `at` is the script's call site, so a log line names the script, not the library. */
function scriptSpanOf(state: VmState, span: Span): Span {
  const innermost = state.frames.at(-1);
  return innermost?.home === 'pybot' ? innermost.at : span;
}

function callSensorOrNav(
  state: VmState,
  name: string,
  args: readonly Value[],
  span: Span
): Step<Value> | undefined {
  if (name === 'host.sensors.scan_system') {
    return callZeroArgCommand(state, 'scan_system', args, span);
  }
  if (name === 'host.sensors.scan_body') {
    return callOneStrCommand(state, { fnName: 'scan_body', param: 'body_id' }, args, span);
  }
  if (name === 'host.sensors.catalog_elements') {
    return callZeroArgCommand(state, 'catalog_elements', args, span);
  }
  if (name === 'host.sensors.known_bodies') {
    return callZeroArgProbe(state, 'known_bodies', args, span);
  }
  if (name === 'host.nav.next_hop_toward') {
    return callOneStrCommand(state, { fnName: 'next_hop_toward', param: 'bearing' }, args, span);
  }
  if (name === 'host.nav.available_bearings') {
    return callZeroArgProbe(state, 'available_bearings', args, span);
  }
  return name === 'host.nav.can_afford_hop' ? callCanAffordHop(state, args, span) : undefined;
}

/** Dispatches a probe host service (`host.{telemetry,sensors,nav,log}`) or a `pybot.v1.debug` function. */
export function callVirtualLib(
  state: VmState,
  name: string,
  args: readonly Value[],
  span: Span
): Step<Value> {
  if (name.startsWith('pybot.v1.debug.')) {
    return callDebugFn(state, name, args, span);
  }
  if (name.startsWith('host.telemetry.')) {
    return callZeroArgProbe(state, name.slice('host.telemetry.'.length), args, span);
  }
  if (name === 'host.log.emit') {
    return callLogEmit(state, args, span);
  }
  return (
    callSensorOrNav(state, name, args, span) ??
    failure(state, errorAt('NameError', `name '${name}' is not defined`, span))
  );
}
