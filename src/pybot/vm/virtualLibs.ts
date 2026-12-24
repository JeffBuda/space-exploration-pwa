import { lookup } from '../../lib/records';
import type { Span } from '../ast/nodes';
import { PYBOT_LIMITS } from '../limits';
import { callDebugFn } from './debugOps';
import type { ProbeLogLevel } from './debugTypes';
import { errorAt } from './errors';
import { callFreighterLib, FREIGHTER_PREFIX } from './freighterLibs';
import { readOneStr, readZeroArg, requireHost } from './hostService';
import { done, failure, type ProbeHostApi, type Step, type VmState } from './state';
import { requireStrArg, type StrArgSpec } from './strArg';
import { NONE, type Value } from './values';
import { callCommand } from './verbs';

const VIRTUAL_PREFIXES: readonly string[] = Object.freeze([
  'host.telemetry.',
  'host.sensors.',
  'host.nav.',
  'host.log.',
  FREIGHTER_PREFIX,
  'pybot.v1.debug.',
]);

const LOG_LEVELS: readonly ProbeLogLevel[] = Object.freeze(['info', 'warn', 'error', 'debug']);

export function isVirtualLibFn(name: string): boolean {
  return VIRTUAL_PREFIXES.some((prefix) => name.startsWith(prefix));
}

function probeHostFor(state: VmState, fnName: string, span: Span): Step<ProbeHostApi> {
  return requireHost(state, state.hosted?.probe, { label: 'probe', fnName }, span);
}

function probeReaders(host: ProbeHostApi): Readonly<Record<string, () => Value>> {
  return {
    ping_status: host.pingStatus,
    remaining_range: host.remainingRange,
    visited_systems: host.visitedSystems,
    current_node: host.currentNode,
    known_bodies: host.knownBodies,
    available_bearings: host.availableBearings,
  };
}

function callZeroArgProbe(
  state: VmState,
  fnName: string,
  args: readonly Value[],
  span: Span
): Step<Value> {
  const host = probeHostFor(state, fnName, span);
  if (!host.ok) {
    return host;
  }
  const read = lookup(probeReaders(host.value), fnName);
  return read === undefined
    ? failure(state, errorAt('NameError', `name '${fnName}' is not defined`, span))
    : readZeroArg(state, { fnName, args, span }, read);
}

function callOneStrCommand(
  state: VmState,
  spec: StrArgSpec,
  args: readonly Value[],
  span: Span
): Step<Value> {
  return callCommand(
    state,
    { name: spec.fnName, params: [{ name: spec.param, kind: 'str' }] },
    args,
    span
  );
}

function callZeroArgCommand(
  state: VmState,
  verb: string,
  args: readonly Value[],
  span: Span
): Step<Value> {
  return callCommand(state, { name: verb, params: [] }, args, span);
}

function callCanAffordHop(state: VmState, args: readonly Value[], span: Span): Step<Value> {
  const host = probeHostFor(state, 'can_afford_hop', span);
  if (!host.ok) {
    return host;
  }
  return readOneStr(
    state,
    { fnName: 'can_afford_hop', args, span },
    'edge_id',
    host.value.canAffordHop
  );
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

/** Dispatches a host service (`host.{telemetry,sensors,nav,log,freighter}`) or a `pybot.v1.debug` function. */
export function callVirtualLib(
  state: VmState,
  name: string,
  args: readonly Value[],
  span: Span
): Step<Value> {
  if (name.startsWith('pybot.v1.debug.')) {
    return callDebugFn(state, name, args, span);
  }
  if (name.startsWith(FREIGHTER_PREFIX)) {
    return callFreighterLib(state, name, args, span);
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
