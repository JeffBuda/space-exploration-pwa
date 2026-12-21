import type { GameState } from '@/engine/gameStateMachine.types';
import { hostScope, type HostInput } from '@/pybot/host/hostScope';
import {
  EMPTY_OBSERVE_REGISTRY,
  knownMapOf,
  observeWithRegistry,
  type PyBotState,
} from '@/pybot/runner';
import type { Value } from '@/pybot/vm/values';

const HOST_GLOBALS: readonly string[] = Object.freeze([
  'ship',
  'system',
  'universe',
  'market',
  'contracts',
  'loans',
  'probes',
  'codex',
  'minigame',
  'clock',
  'legal',
]);

export function observeIdeState(state: GameState): ReturnType<typeof observeWithRegistry> {
  const base = observeWithRegistry(state, EMPTY_OBSERVE_REGISTRY);
  const activeMinigame =
    state.gamePhase === 'MINIGAME' && state.minigames.active !== null
      ? state.minigames.active.kind
      : null;
  return { ...base, activeMinigame };
}

const entriesToObject = (
  entries: Iterable<readonly [string | number, Value]>
): Readonly<Record<string, unknown>> =>
  Object.fromEntries([...entries].map(([k, v]) => [String(k), valueToPlain(v)]));

const isScalar = (
  value: Value
): value is Extract<Value, { readonly type: 'bool' | 'int' | 'str' }> =>
  value.type === 'bool' || value.type === 'int' || value.type === 'str';

function collectionToPlain(value: Value): unknown {
  if (value.type === 'list' || value.type === 'tuple') return value.items.map(valueToPlain);
  if (value.type === 'dict' || value.type === 'view') return entriesToObject(value.entries);
  return value.type === 'record' ? entriesToObject(value.fields) : value.type;
}

function valueToPlain(value: Value): unknown {
  if (value.type === 'None') return null;
  if (isScalar(value)) return value.value;
  if (value.type === 'float') return Number.isFinite(value.value) ? value.value : null;
  return collectionToPlain(value);
}

export function scriptViewSnapshot(
  state: GameState,
  pybot: PyBotState
): Readonly<Record<string, unknown>> {
  const input: HostInput = {
    observation: observeIdeState(state),
    runner: { offlineSeconds: pybot.offlineSeconds, runCount: pybot.counters.runs },
    map: knownMapOf(state),
  };
  const scope = hostScope(input);
  return Object.fromEntries(
    HOST_GLOBALS.map((name) => {
      const val = scope(name);
      return [name, val === undefined ? null : valueToPlain(val)];
    })
  );
}
