/** The IndexedDB schema version. Each step in the upgrade list (`io/openLibrary.ts`) moves the database up one. */
export const LIBRARY_SCHEMA_VERSION = 1;

/** The PyBot language version every save is stamped with (LANGUAGE.md section 11, PB-146). */
export const LANGUAGE_VERSION = 1;

/** The seed a new script starts with; the seed picker (S6-4) changes it. */
export const DEFAULT_SEED = 1;

export type JsonValue = null | boolean | number | string | readonly JsonValue[] | JsonObject;

export interface JsonObject {
  readonly [key: string]: JsonValue;
}

/** One saved script as it is stored. `order` is its place in the library; `languageVersion` is stamped at every save (PB-146). */
export interface ScriptRecord {
  readonly id: string;
  readonly name: string;
  readonly source: string;
  readonly order: number;
  readonly languageVersion: number;
  readonly seed: number;
  readonly lastMemory: JsonObject;
}

export type ParseOutcome =
  | { readonly ok: true; readonly record: ScriptRecord }
  | { readonly ok: false; readonly reason: string };

/** Plain JSON only: no NaN or infinities, no functions, no class instances, so memory reads back as it was written. */
function isJsonValue(value: unknown): value is JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return true;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }
  if (Array.isArray(value)) {
    return value.every((item: unknown) => isJsonValue(item));
  }
  return isPlainObject(value) && Object.values(value).every((item) => isJsonValue(item));
}

function isPlainObject(value: unknown): value is Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

const isJsonRecord = (value: unknown): value is JsonObject =>
  isPlainObject(value) && isJsonValue(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

const isSafeCount = (value: unknown, minimum: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;

type FieldRead =
  | { readonly ok: true; readonly record: ScriptRecord }
  | { readonly ok: false; readonly field: string };

/** Checks each stored field in turn and names the first one that is wrong. */
function readFields(raw: Readonly<Record<string, unknown>>): FieldRead {
  const { id, name, source, order, languageVersion, seed, lastMemory } = raw;
  if (!isNonEmptyString(id)) {
    return { ok: false, field: 'id' };
  }
  if (!isNonEmptyString(name)) {
    return { ok: false, field: 'name' };
  }
  if (typeof source !== 'string') {
    return { ok: false, field: 'source' };
  }
  if (!isSafeCount(order, 1)) {
    return { ok: false, field: 'order' };
  }
  if (!isSafeCount(languageVersion, 1)) {
    return { ok: false, field: 'languageVersion' };
  }
  if (!isSafeCount(seed, 0)) {
    return { ok: false, field: 'seed' };
  }
  if (!isJsonRecord(lastMemory)) {
    return { ok: false, field: 'lastMemory' };
  }
  return { ok: true, record: { id, name, source, order, languageVersion, seed, lastMemory } };
}

/** Reads one stored value as a script. Anything else is refused with a reason the player can read. */
export function parseScriptRecord(raw: unknown): ParseOutcome {
  if (!isPlainObject(raw)) {
    return { ok: false, reason: 'not a saved script' };
  }
  const read = readFields(raw);
  if (!read.ok) {
    return { ok: false, reason: `invalid field: ${read.field}` };
  }
  const { record } = read;
  if (record.languageVersion > LANGUAGE_VERSION) {
    return {
      ok: false,
      reason: `saved with PyBot language version ${record.languageVersion}; this IDE reads up to ${LANGUAGE_VERSION}. Update PyBotIDE to open it.`,
    };
  }
  return { ok: true, record };
}

export interface LoadedScripts {
  /** Readable scripts, in the order they were given (IndexedDB returns them in the library's order). */
  readonly scripts: readonly ScriptRecord[];
  /** One reason per stored value that could not be opened. Those values stay in the database. */
  readonly refused: readonly string[];
}

export function loadScripts(stored: readonly unknown[]): LoadedScripts {
  const outcomes = stored.map((raw) => parseScriptRecord(raw));
  return {
    scripts: outcomes.flatMap((outcome) => (outcome.ok ? [outcome.record] : [])),
    refused: outcomes.flatMap((outcome) => (outcome.ok ? [] : [outcome.reason])),
  };
}

/** The fields an edit can change. Saves write only these, so an edit never overwrites a rename made elsewhere. */
export interface ScriptPatch {
  readonly name?: string;
  readonly source?: string;
}

/** Every save stamps the record with the language version that wrote it (PB-146). */
export function applyPatch(record: ScriptRecord, patch: ScriptPatch): ScriptRecord {
  return {
    ...record,
    name: patch.name ?? record.name,
    source: patch.source ?? record.source,
    languageVersion: LANGUAGE_VERSION,
  };
}

export function newRecord(id: string, name: string, source: string, order: number): ScriptRecord {
  return {
    id,
    name,
    source,
    order,
    languageVersion: LANGUAGE_VERSION,
    seed: DEFAULT_SEED,
    lastMemory: {},
  };
}
