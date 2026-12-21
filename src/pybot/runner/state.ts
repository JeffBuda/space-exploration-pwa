import type { GameState } from '@/engine/gameStateMachine.types';
import type { ReadonlyDeep } from '../host/plannedAction';
import { sortedBy } from './sort';
import type { ErrorKind, TraceLine } from '../vm/errors';
import { seededRandom, type RandomState } from '../vm/random/mersenne';
import {
  boolValue,
  dictValue,
  floatValue,
  intValue,
  listValue,
  NONE,
  strValue,
  type DictKey,
  type Value,
} from '../vm/values';

/** Immutable view of the engine's GameState accepted by PyBot's pure runner. */
export type RunnerGameState = ReadonlyDeep<GameState>;

/** Lifecycle modes of the PyBot runner (SPEC.md section 8). */
export type PyBotMode = 'IDLE' | 'ACTIVE' | 'PAUSED' | 'FAULT' | 'ENDED';

export type JsonPrimitive = null | boolean | number | string;
export type JsonValue = JsonPrimitive | readonly JsonValue[] | JsonObject;
export interface JsonObject {
  readonly [key: string]: JsonValue;
}

/** One top-level `memory` entry and its serialised UTF-8 JSON size in bytes. */
export interface MemoryKeySize {
  readonly key: string;
  readonly bytes: number;
}

/** One frame of a fault's call stack, flattened to JSON-safe coordinates. */
export interface StackFrame {
  readonly name: string;
  readonly line: number;
  readonly col: number;
}

/** Structured fault report recorded when a run raises (SPEC.md section 6). */
export interface PyBotFault {
  readonly kind: ErrorKind;
  readonly message: string;
  readonly line: number;
  readonly col: number;
  readonly stack: readonly StackFrame[];
  readonly memoryKeys: readonly MemoryKeySize[];
}

export interface PyBotCounters {
  readonly runs: number;
  readonly commandsSent: number;
}

/** Persistent runner state (SPEC.md section 7). */
export interface PyBotState {
  readonly mode: PyBotMode;
  readonly scriptId: string;
  readonly scriptName: string;
  readonly source: string;
  readonly languageVersion: number;
  readonly memory: JsonObject;
  readonly rng: RandomState;
  readonly lastFingerprint: string;
  readonly lastRunAtSeconds: number | null;
  readonly nextHeartbeatAtSeconds: number;
  readonly offlineSeconds: number;
  readonly wakeAtSeconds: number | null;
  readonly fault: PyBotFault | null;
  readonly counters: PyBotCounters;
}

export interface ActivationInput {
  readonly scriptId: string;
  readonly scriptName: string;
  readonly source: string;
  readonly languageVersion: number;
  readonly resetMemory?: boolean;
  readonly nowSeconds?: number;
}

const DEFAULT_MEMORY: JsonObject = Object.freeze({});
const EMPTY_COUNTERS: PyBotCounters = Object.freeze({ runs: 0, commandsSent: 0 });

/** Initial idle PyBot state seeded for deterministic execution. */
export function createIdlePyBot(seed = 0): PyBotState {
  return {
    mode: 'IDLE',
    scriptId: '',
    scriptName: '',
    source: '',
    languageVersion: 1,
    memory: DEFAULT_MEMORY,
    rng: seededRandom(seed),
    lastFingerprint: '',
    lastRunAtSeconds: null,
    nextHeartbeatAtSeconds: 0,
    offlineSeconds: 0,
    wakeAtSeconds: null,
    fault: null,
    counters: EMPTY_COUNTERS,
  };
}

/** Snapshot a checked script into ACTIVE mode, optionally resetting persistent memory. */
export function activatePyBot(prev: PyBotState, input: ActivationInput): PyBotState {
  const nowSeconds = input.nowSeconds ?? 0;
  return {
    ...prev,
    mode: 'ACTIVE',
    scriptId: input.scriptId,
    scriptName: input.scriptName,
    source: input.source,
    languageVersion: input.languageVersion,
    memory: input.resetMemory === true ? DEFAULT_MEMORY : prev.memory,
    lastFingerprint: '',
    lastRunAtSeconds: null,
    nextHeartbeatAtSeconds: nowSeconds,
    offlineSeconds: 0,
    wakeAtSeconds: null,
    fault: null,
  };
}

/** Pause an ACTIVE PyBot; leaves every other mode untouched. */
export function pausePyBot(prev: PyBotState): PyBotState {
  return prev.mode === 'ACTIVE' ? { ...prev, mode: 'PAUSED' } : prev;
}

/** Resume a PAUSED or FAULTed PyBot back to ACTIVE, clearing the previous fault and fingerprint. */
export function resumePyBot(prev: PyBotState): PyBotState {
  if (prev.mode !== 'PAUSED' && prev.mode !== 'FAULT') {
    return prev;
  }
  return { ...prev, mode: 'ACTIVE', fault: null, lastFingerprint: '' };
}

/** Deactivate PyBot to IDLE while keeping its persistent memory and RNG stream. */
export function deactivatePyBot(prev: PyBotState): PyBotState {
  return {
    ...prev,
    mode: 'IDLE',
    lastFingerprint: '',
    lastRunAtSeconds: null,
    nextHeartbeatAtSeconds: 0,
    offlineSeconds: 0,
    wakeAtSeconds: null,
    fault: null,
  };
}

/** Record elapsed offline seconds so the next evaluation runs as an offline wake. */
export function withOfflineSeconds(prev: PyBotState, offlineSeconds: number): PyBotState {
  const safe = Number.isFinite(offlineSeconds) && offlineSeconds > 0 ? offlineSeconds : 0;
  return { ...prev, offlineSeconds: safe };
}

function compareKeys(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

function isJsonObject(value: JsonValue): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Flatten a VM trace into JSON-safe stack frames. */
export function traceToStackFrames(trace: readonly TraceLine[]): readonly StackFrame[] {
  return trace.map((entry): StackFrame => ({
    name: entry.name,
    line: entry.span.line,
    col: entry.span.col,
  }));
}

function vmScalarToJson(value: Value): JsonPrimitive {
  if (value.type === 'bool' || value.type === 'str' || value.type === 'int') return value.value;
  if (value.type === 'float') return Number.isFinite(value.value) ? value.value : null;
  return null;
}

function vmValueToJson(value: Value): JsonValue {
  if (value.type === 'list') return value.items.map(vmValueToJson);
  if (value.type === 'dict') return valueToJson(value);
  return vmScalarToJson(value);
}

/** Convert a VM dict value into a plain JSON object (non-string keys and non-JSON values become safe defaults). */
export function valueToJson(value: Value): JsonObject {
  if (value.type !== 'dict') {
    return DEFAULT_MEMORY;
  }
  const entries = [...value.entries].flatMap(
    (entry: readonly [DictKey, Value]): readonly (readonly [string, JsonValue])[] =>
      typeof entry[0] === 'string' ? [[entry[0], vmValueToJson(entry[1])]] : []
  );
  return Object.fromEntries(entries);
}

function jsonNumberToValue(item: number): Value {
  if (!Number.isFinite(item)) return NONE;
  return Number.isSafeInteger(item) ? intValue(item) : floatValue(item);
}

function jsonItemToValue(item: JsonValue): Value {
  if (item === null) return NONE;
  if (typeof item === 'boolean') return boolValue(item);
  if (typeof item === 'string') return strValue(item);
  if (typeof item === 'number') return jsonNumberToValue(item);
  if (Array.isArray(item)) return listValue(item.map(jsonItemToValue));
  return isJsonObject(item) ? jsonObjectToValue(item) : NONE;
}

function jsonObjectToValue(obj: Readonly<Record<string, JsonValue>>): Value {
  const pairs: readonly (readonly [DictKey, Value])[] = Object.entries(obj).map(
    (entry: readonly [string, JsonValue]): readonly [DictKey, Value] => [
      entry[0],
      jsonItemToValue(entry[1]),
    ]
  );
  return dictValue(new Map<DictKey, Value>(pairs));
}

/** Convert a persistent JSON memory object back into a VM dict value. */
export function jsonToValue(obj: JsonObject): Value {
  return jsonObjectToValue(obj);
}

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** Canonical key-sorted JSON text so object equality does not depend on insertion order. */
export function canonicalJson(value: JsonValue): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }
  if (!isJsonObject(value)) {
    return JSON.stringify(value);
  }
  const sortedKeys = sortedBy(Object.keys(value), compareKeys);
  const body = sortedKeys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);
  return `{${body.join(',')}}`;
}

/** Measure each top-level memory key's serialised UTF-8 byte size, largest first. */
export function memoryKeySizes(memory: Value): readonly MemoryKeySize[] {
  if (memory.type !== 'dict') {
    return [];
  }
  const sizes = [...memory.entries].flatMap(
    (entry: readonly [DictKey, Value]): readonly MemoryKeySize[] =>
      typeof entry[0] === 'string'
        ? [{ key: entry[0], bytes: utf8ByteLength(JSON.stringify(vmValueToJson(entry[1]))) }]
        : []
  );
  return sortedBy(sizes, (a, b) =>
    a.bytes !== b.bytes ? b.bytes - a.bytes : compareKeys(a.key, b.key)
  );
}
