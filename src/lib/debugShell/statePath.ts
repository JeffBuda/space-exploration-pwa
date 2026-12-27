/** Paths into the game state: "colonies[0].bodyId", read, fixed when misspelt, and printed back. */
import { matchTarget } from '../copilotMatch';
import { lookup } from '../records';
import type { Correction, Parsed, PathSegment } from './types';

export type Segment = PathSegment;

export interface ResolvedPath {
  readonly segments: readonly Segment[];
  readonly notes: readonly Correction[];
}

export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isContainer = (value: unknown): value is object =>
  typeof value === 'object' && value !== null;

/** The names a container's children go by: its keys, or "0", "1", … for a list. */
export function childKeys(value: unknown): readonly string[] {
  if (Array.isArray(value)) return value.map((_, at) => String(at));
  return isRecord(value) ? Object.keys(value) : [];
}

export function childOf(value: unknown, key: string): unknown {
  if (Array.isArray(value)) return value.at(Number(key));
  return isRecord(value) ? lookup(value, key) : undefined;
}

/** "colonies[0].bodyId" and "colonies.0.bodyId" both give colonies, 0, bodyId. */
export const splitPath = (text: string): readonly string[] =>
  text
    .replace(/\[(-?\d+)\]/g, '.$1')
    .split('.')
    .filter((part) => part !== '');

export function formatPath(segments: readonly Segment[]): string {
  if (segments.length === 0) return 'state';
  return segments.reduce<string>((text, segment, at) => {
    if (typeof segment === 'number') return `${text}[${String(segment)}]`;
    return at === 0 ? segment : `${text}.${segment}`;
  }, '');
}

const SHOWN_KEYS = 12;

function keyList(keys: readonly string[]): string {
  const shown = keys.slice(0, SHOWN_KEYS).join(', ');
  return keys.length > SHOWN_KEYS ? `${shown} and ${String(keys.length - SHOWN_KEYS)} more` : shown;
}

function listStep(
  list: readonly unknown[],
  word: string,
  where: string
): Parsed<{ readonly segment: Segment; readonly meant: string | null }> {
  const index = /^-?\d+$/.test(word) ? Number(word) : Number.NaN;
  const at = index < 0 ? list.length + index : index;
  if (Number.isInteger(at) && at >= 0 && at < list.length)
    return { ok: true, value: { segment: at, meant: null } };
  const range =
    list.length === 0
      ? 'is empty'
      : `has ${String(list.length)} items (0 to ${String(list.length - 1)})`;
  return { ok: false, error: `${where} ${range}; “${word}” is not one of them.` };
}

function recordStep(
  keys: readonly string[],
  word: string,
  where: string
): Parsed<{ readonly segment: Segment; readonly meant: string | null }> {
  const found = matchTarget(
    word,
    keys.map((key) => ({ value: key, keys: [key] }))
  );
  if (found.status === 'match')
    return {
      ok: true,
      value: { segment: found.value, meant: found.via === 'typo' ? found.value : null },
    };
  const options = found.status === 'ambiguous' ? found.values : keys;
  return {
    ok: false,
    error: `${where} has no field “${word}”. ${found.status === 'ambiguous' ? 'It fits' : 'Fields:'} ${keyList(options)}.`,
  };
}

/** Follows `text` from `root`, fixing a misspelt field on the way. A field that is not there is an error that lists the ones that are. */
export function resolvePath(root: unknown, text: string): Parsed<ResolvedPath> {
  let value = root;
  const segments: Segment[] = [];
  const notes: Correction[] = [];
  for (const word of splitPath(text)) {
    const where = formatPath(segments);
    if (!isContainer(value))
      return { ok: false, error: `${where} is a plain value with no fields under it.` };
    const next = Array.isArray(value)
      ? listStep(value, word, where)
      : recordStep(childKeys(value), word, where);
    if (!next.ok) return next;
    segments.push(next.value.segment);
    if (next.value.meant !== null) notes.push({ typed: word, meant: next.value.meant });
    value = childOf(value, String(next.value.segment));
  }
  return { ok: true, value: { segments, notes } };
}

export const walk = (root: unknown, segments: readonly Segment[]): unknown =>
  segments.reduce<unknown>((value, segment) => childOf(value, String(segment)), root);

export interface Described {
  readonly type: string;
  readonly size: number | null;
  readonly text: string;
}

const MAX_TEXT = 80;

const count = (n: number, word: string): string => `${String(n)} ${word}${n === 1 ? '' : 's'}`;

export function describe(value: unknown): Described {
  if (value === null) return { type: 'null', size: null, text: 'null' };
  if (Array.isArray(value))
    return { type: 'list', size: value.length, text: `[${count(value.length, 'item')}]` };
  if (isRecord(value)) {
    const size = Object.keys(value).length;
    return { type: 'object', size, text: `{${count(size, 'field')}}` };
  }
  if (typeof value === 'string') {
    const cut = value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}…` : value;
    return { type: 'text', size: value.length, text: `"${cut}"` };
  }
  if (typeof value === 'number' || typeof value === 'boolean')
    return { type: typeof value, size: null, text: String(value) };
  return {
    type: typeof value,
    size: null,
    text: typeof value === 'undefined' ? '(none)' : '(other)',
  };
}
