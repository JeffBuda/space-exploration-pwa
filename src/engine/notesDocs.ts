/**
 * Comms → Notes documents: a pure, copy-on-write list of notes, saved with the game, plus the
 * fault-dump formatter used by "Copy Source to Note". Ids and clocks are passed in, so every helper
 * is deterministic and no input array or object is ever mutated.
 */
import { isPlainRecord } from './plainRecord';
import type { HackBotFaultDump } from './hackBot.types';
import type { NoteDoc, NoteDocPatch } from './notes.types';

export type { NoteDoc, NoteDocPatch } from './notes.types';

/** Bodies above this size get a non-blocking warning; the text itself is never truncated. */
export const LARGE_NOTE_BODY_CHARS = 16_000;

const NOTE_ID_PREFIX = 'note-';

/** A fresh id above every existing `note-<n>` id, so ids stay unique after deletes. */
export function nextNoteDocId(notes: readonly NoteDoc[]): string {
  const highest = notes.reduce((max, note) => {
    if (!note.id.startsWith(NOTE_ID_PREFIX)) return max;
    const n = Number(note.id.slice(NOTE_ID_PREFIX.length));
    return Number.isInteger(n) && n > max ? n : max;
  }, 0);
  return `${NOTE_ID_PREFIX}${highest + 1}`;
}

/** Appends a new note. Existing notes are never overwritten, even when ids repeat. */
export function createNoteDoc(
  notes: readonly NoteDoc[],
  input: Omit<NoteDoc, 'createdAtMs' | 'updatedAtMs'> & { readonly nowMs: number }
): NoteDoc[] {
  const { nowMs, ...fields } = input;
  const doc: NoteDoc = { ...fields, createdAtMs: nowMs, updatedAtMs: nowMs };
  return [...notes, doc];
}

/** Applies `patch` to the note with `id`; an omitted field keeps its current text. */
export function updateNoteDoc(
  notes: readonly NoteDoc[],
  id: string,
  patch: NoteDocPatch,
  nowMs: number
): NoteDoc[] {
  return notes.map((note) =>
    note.id === id
      ? {
          ...note,
          title: patch.title ?? note.title,
          body: patch.body ?? note.body,
          updatedAtMs: nowMs,
        }
      : note
  );
}

export function deleteNoteDoc(notes: readonly NoteDoc[], id: string): NoteDoc[] {
  return notes.filter((note) => note.id !== id);
}

/**
 * Returns `source` unchanged without a fault. With a fault, appends the line, the full trace and the
 * memory snapshot as JSON, verbatim: a fault dump is evidence, so nothing is cut short.
 */
export function formatFaultDump(source: string, fault?: HackBotFaultDump): string {
  if (fault === undefined) return source;
  return [
    source,
    '',
    '# FAULT DUMP',
    `line: ${fault.line}`,
    '# TRACE',
    fault.trace,
    '# MEMORY',
    stringifyMemory(fault.memorySnapshot),
  ].join('\n');
}

/** Cyclic or BigInt snapshots cannot be JSON-encoded; they are named rather than dropped silently. */
function stringifyMemory(snapshot: unknown): string {
  try {
    const json = jsonOf(snapshot);
    return json ?? String(snapshot);
  } catch {
    return '[memory snapshot could not be serialized]';
  }
}

/** `JSON.stringify` yields `undefined` for values JSON cannot represent, such as functions. */
function jsonOf(value: unknown): string | undefined {
  return JSON.stringify(value, null, 2);
}

export function isLargeNoteBody(body: string, thresholdChars = LARGE_NOTE_BODY_CHARS): boolean {
  return body.length > thresholdChars;
}

export function serializeNotesDocs(notes: readonly NoteDoc[]): string {
  return JSON.stringify(notes);
}

/**
 * Reads saved notes. Missing, null, non-JSON or non-array input yields `[]`; entries that are not
 * well-formed notes are dropped one by one, so a single bad entry never hides the rest.
 */
export function hydrateNotesDocs(raw: string | null | undefined): NoteDoc[] {
  if (raw === null || raw === undefined) return [];
  return parseNoteDocs(parseJsonOrUndefined(raw));
}

/** `JSON.parse` for a save string; text that is not JSON yields `undefined`, which reads as `[]`. */
function parseJsonOrUndefined(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** Keeps the well-formed entries of an already-parsed save value; anything else yields `[]`. */
export function parseNoteDocs(value: unknown): NoteDoc[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry: unknown): entry is NoteDoc => isNoteDoc(entry));
}

function isNoteDoc(value: unknown): value is NoteDoc {
  if (!isPlainRecord(value)) return false;
  const doc = value;
  return (
    typeof doc.id === 'string' &&
    typeof doc.title === 'string' &&
    typeof doc.body === 'string' &&
    isFiniteNumber(doc.createdAtMs) &&
    isFiniteNumber(doc.updatedAtMs) &&
    (doc.sourceBotId === undefined || typeof doc.sourceBotId === 'string') &&
    (doc.hasFaultDump === undefined || typeof doc.hasFaultDump === 'boolean')
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
