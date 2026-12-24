import { describe, expect, it } from 'vitest';
import { deepFreeze } from '@/test/deepFreeze';
import {
  createNoteDoc,
  deleteNoteDoc,
  formatFaultDump,
  hydrateNotesDocs,
  isLargeNoteBody,
  LARGE_NOTE_BODY_CHARS,
  serializeNotesDocs,
  updateNoteDoc,
  type NoteDoc,
} from './notesStore';

const FIRST: NoteDoc = {
  id: 'note-1',
  title: 'Route scan',
  body: 'Unrevealed ids: sys-7, sys-9',
  createdAtMs: 100,
  updatedAtMs: 100,
};

const SECOND: NoteDoc = {
  id: 'note-2',
  title: 'Fault dump',
  body: 'line 4 failed',
  createdAtMs: 200,
  updatedAtMs: 200,
  sourceBotId: 'bot-a',
  hasFaultDump: true,
};

describe('createNoteDoc', () => {
  it('appends a new note and keeps every existing note untouched', () => {
    const notes = deepFreeze([FIRST]);
    const next = createNoteDoc(notes, { id: 'note-2', title: 'New', body: 'b', nowMs: 500 });

    expect(next).toHaveLength(2);
    expect(next[0]).toEqual(FIRST);
    expect(next[1]).toEqual({
      id: 'note-2',
      title: 'New',
      body: 'b',
      createdAtMs: 500,
      updatedAtMs: 500,
    });
    expect(notes).toEqual([FIRST]);
  });

  it('never overwrites when several notes are created in a row', () => {
    const once = createNoteDoc([], { id: 'a', title: 'A', body: '1', nowMs: 1 });
    const twice = createNoteDoc(once, { id: 'b', title: 'B', body: '2', nowMs: 2 });
    const thrice = createNoteDoc(twice, { id: 'c', title: 'C', body: '3', nowMs: 3 });

    expect(thrice.map((note) => note.id)).toEqual(['a', 'b', 'c']);
    expect(thrice[0]).toEqual(once[0]);
  });

  it('carries the optional source bot and fault flag through', () => {
    const [doc] = createNoteDoc([], {
      id: 'x',
      title: 'T',
      body: 'B',
      sourceBotId: 'bot-a',
      hasFaultDump: true,
      nowMs: 9,
    });

    expect(doc?.sourceBotId).toBe('bot-a');
    expect(doc?.hasFaultDump).toBe(true);
  });
});

describe('updateNoteDoc', () => {
  it('changes only the targeted note and stamps updatedAtMs, keeping createdAtMs', () => {
    const notes = deepFreeze([FIRST, SECOND]);
    const next = updateNoteDoc(notes, 'note-1', { body: 'edited' }, 900);

    expect(next[0]).toEqual({ ...FIRST, body: 'edited', updatedAtMs: 900 });
    expect(next[1]).toBe(SECOND);
    expect(notes[0]).toEqual(FIRST);
  });

  it('keeps a field the patch leaves out, and accepts an empty string as a real value', () => {
    const titleOnly = updateNoteDoc([FIRST], 'note-1', { title: 'Renamed' }, 5);
    const cleared = updateNoteDoc([FIRST], 'note-1', { body: '' }, 6);

    expect(titleOnly[0]?.body).toBe(FIRST.body);
    expect(cleared[0]?.body).toBe('');
    expect(cleared[0]?.title).toBe(FIRST.title);
  });

  it('leaves the list equal when the id does not exist', () => {
    const notes = deepFreeze([FIRST]);
    expect(updateNoteDoc(notes, 'missing', { title: 'x' }, 1)).toEqual([FIRST]);
  });
});

describe('deleteNoteDoc', () => {
  it('removes only the targeted note without mutating the input', () => {
    const notes = deepFreeze([FIRST, SECOND]);
    const next = deleteNoteDoc(notes, 'note-1');

    expect(next).toEqual([SECOND]);
    expect(notes).toEqual([FIRST, SECOND]);
  });
});

describe('formatFaultDump', () => {
  it('returns the source unchanged when there is no fault', () => {
    expect(formatFaultDump('print(1)')).toBe('print(1)');
  });

  it('keeps the full source, the fault line, the full trace and the memory JSON', () => {
    const source = 'def on_tick(ctx, mem):\n    buy("HOME", "SYM", 5)';
    const trace = 'Traceback:\n  line 2: insufficient credits';
    const out = formatFaultDump(source, {
      line: 2,
      trace,
      memorySnapshot: { cycle: 3, held: ['ore'] },
      capturedAtMs: 1,
    });

    expect(out.startsWith(source)).toBe(true);
    expect(out).toContain('line: 2');
    expect(out).toContain(trace);
    expect(out).toContain(JSON.stringify({ cycle: 3, held: ['ore'] }, null, 2));
  });

  it('never truncates a long source or trace', () => {
    const source = 'x'.repeat(40_000);
    const trace = 'y'.repeat(40_000);
    const out = formatFaultDump(source, { line: 1, trace, memorySnapshot: {}, capturedAtMs: 1 });

    expect(out).toContain(source);
    expect(out).toContain(trace);
  });

  it('names a memory snapshot that cannot be serialized instead of throwing', () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    const out = formatFaultDump('s', {
      line: 1,
      trace: 't',
      memorySnapshot: cyclic,
      capturedAtMs: 1,
    });

    expect(out).toContain('[memory snapshot could not be serialized]');
    expect(out).toContain('t');
  });
});

describe('isLargeNoteBody', () => {
  it('flags bodies strictly above the default threshold', () => {
    expect(isLargeNoteBody('a'.repeat(LARGE_NOTE_BODY_CHARS))).toBe(false);
    expect(isLargeNoteBody('a'.repeat(LARGE_NOTE_BODY_CHARS + 1))).toBe(true);
  });

  it('honours a custom threshold', () => {
    expect(isLargeNoteBody('abcd', 3)).toBe(true);
    expect(isLargeNoteBody('abc', 3)).toBe(false);
  });
});

describe('serializeNotesDocs / hydrateNotesDocs', () => {
  it('round-trips notes exactly', () => {
    const notes = [FIRST, SECOND];
    expect(hydrateNotesDocs(serializeNotesDocs(notes))).toEqual(notes);
  });

  it('defaults undefined, null and invalid JSON to an empty list', () => {
    expect(hydrateNotesDocs(undefined)).toEqual([]);
    expect(hydrateNotesDocs(null)).toEqual([]);
    expect(hydrateNotesDocs('{not json')).toEqual([]);
  });

  it('defaults a JSON value that is not an array to an empty list', () => {
    expect(hydrateNotesDocs('{"id":"x"}')).toEqual([]);
    expect(hydrateNotesDocs('"text"')).toEqual([]);
  });

  it('drops malformed entries but keeps the valid ones', () => {
    const raw = JSON.stringify([
      FIRST,
      null,
      { id: 1 },
      'junk',
      { ...SECOND, createdAtMs: 'soon' },
    ]);
    expect(hydrateNotesDocs(raw)).toEqual([FIRST]);
  });
});
