import { lookup } from '../../lib/records';
import type { Span } from '../ast/nodes';
import type { VerbParam } from '../verbs/table';
import { errorAt } from './errors';
import { readOneStr, readZeroArg, requireHost } from './hostService';
import { failure, type FreighterHostApi, type Step, type VmState } from './state';
import type { Value } from './values';
import { callCommand } from './verbs';

export const FREIGHTER_PREFIX = 'host.freighter.';

const SYMBOL: VerbParam = Object.freeze({ name: 'symbol', kind: 'str' });
const QTY: VerbParam = Object.freeze({ name: 'qty', kind: 'int' });
const NODE_ID: VerbParam = Object.freeze({ name: 'node_id', kind: 'str' });

/** The commands a freighter script may return. Each only builds a command value; the engine plans it later. */
const COMMAND_PARAMS: Readonly<Record<string, readonly VerbParam[]>> = Object.freeze({
  buy: [SYMBOL, QTY],
  sell: [SYMBOL, QTY],
  depart: [NODE_ID],
});

function zeroArgReaders(host: FreighterHostApi): Readonly<Record<string, () => Value>> {
  return {
    here: host.here,
    cargo: host.cargo,
    lanes: host.lanes,
    free_space: host.freeSpace,
  };
}

interface StrReader {
  readonly param: string;
  readonly read: (arg: string) => Value;
}

function oneStrReaders(host: FreighterHostApi): Readonly<Record<string, StrReader>> {
  return {
    quote: { param: 'symbol', read: host.quote },
    held: { param: 'symbol', read: host.held },
    seconds_to: { param: 'node_id', read: host.secondsTo },
  };
}

/**
 * Dispatches a `host.freighter.*` service call: a fog-safe read of the freighter's own port, or a command value.
 * Only the prelude reaches these; a script reaches them through `pybot.v1.freighter`.
 */
export function callFreighterLib(
  state: VmState,
  name: string,
  args: readonly Value[],
  span: Span
): Step<Value> {
  const member = name.slice(FREIGHTER_PREFIX.length);
  const host = requireHost(
    state,
    state.hosted?.freighter,
    { label: 'freighter', fnName: member },
    span
  );
  if (!host.ok) {
    return host;
  }
  const params = lookup(COMMAND_PARAMS, member);
  if (params !== undefined) {
    return callCommand(state, { name: member, params }, args, span);
  }
  const zero = lookup(zeroArgReaders(host.value), member);
  if (zero !== undefined) {
    return readZeroArg(state, { fnName: member, args, span }, zero);
  }
  const one = lookup(oneStrReaders(host.value), member);
  return one === undefined
    ? failure(state, errorAt('NameError', `name '${name}' is not defined`, span))
    : readOneStr(state, { fnName: member, args, span }, one.param, one.read);
}
