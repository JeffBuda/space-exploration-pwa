/**
 * Comms → Notes documents: a pure, copy-on-write list of notes plus the fault-dump formatter used by
 * "Copy Source to Note". Ids and clocks are passed in, so every helper is deterministic and no input
 * array or object is ever mutated.
 */
import { isRecord } from './records';

export interface NoteDoc {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly createdAtMs: number;
  readonly updatedAtMs: number;
  readonly sourceBotId?: string;
  readonly hasFaultDump?: boolean;
}

export interface FaultDumpPayload {
  readonly line: number;
  readonly trace: string;
  readonly memorySnapshot: unknown;
  readonly capturedAtMs: number;
}

export interface NoteDocPatch {
  readonly title?: string;
  readonly body?: string;
}

/** Bodies above this size get a non-blocking warning; the text itself is never truncated. */
export const LARGE_NOTE_BODY_CHARS = 16_000;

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
      ? { ...note, title: patch.title ?? note.title, body: patch.body ?? note.body, updatedAtMs: nowMs }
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
export function formatFaultDump(source: string, fault?: FaultDumpPayload): string {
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
    const json: string | undefined = JSON.stringify(snapshot, null, 2);
    return json ?? String(snapshot);
  } catch {
    return '[memory snapshot could not be serialized]';
  }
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
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((entry: unknown): entry is NoteDoc => isNoteDoc(entry));
}

function isNoteDoc(value: unknown): value is NoteDoc {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.body === 'string' &&
    isFiniteNumber(value.createdAtMs) &&
    isFiniteNumber(value.updatedAtMs) &&
    (value.sourceBotId === undefined || typeof value.sourceBotId === 'string') &&
    (value.hasFaultDump === undefined || typeof value.hasFaultDump === 'boolean')
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
