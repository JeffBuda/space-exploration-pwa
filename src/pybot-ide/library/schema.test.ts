import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PROPERTY_RUNS } from '@/test/propertyBudget';
import {
  applyPatch,
  DEFAULT_SEED,
  LANGUAGE_VERSION,
  LIBRARY_SCHEMA_VERSION,
  loadScripts,
  parseScriptRecord,
  type ScriptRecord,
} from './schema';

const validRecord: ScriptRecord = {
  id: 'a1',
  name: 'Mining loop',
  source: 'def main():\n    return None\n',
  order: 1,
  languageVersion: LANGUAGE_VERSION,
  seed: DEFAULT_SEED,
  lastMemory: { count: 2, labels: ['x', 'y'] },
};

const jsonLeaf = fc.oneof(
  fc.constant(null),
  fc.boolean(),
  fc.integer(),
  fc.string({ maxLength: 12 })
);

describe('PyBotIDE library schema', () => {
  it('keeps the IndexedDB schema at version 1 until a step is added to the upgrade list', () => {
    expect(LIBRARY_SCHEMA_VERSION).toBe(1);
  });

  it('accepts a version 1 record and returns every field unchanged', () => {
    expect(parseScriptRecord(validRecord)).toEqual({ ok: true, record: validRecord });
  });

  it('applyPatch changes only the named fields', () => {
    expect(applyPatch(validRecord, { name: 'Renamed' })).toEqual({
      ...validRecord,
      name: 'Renamed',
    });
    expect(applyPatch(validRecord, { source: 'x = 2\n' })).toEqual({
      ...validRecord,
      source: 'x = 2\n',
    });
  });

  it('applyPatch stamps the current language version on every save', () => {
    expect(applyPatch(validRecord, {}).languageVersion).toBe(LANGUAGE_VERSION);
  });

  it('refuses anything that is not an object, naming the record as not a script', () => {
    for (const raw of [null, 'def main(): pass', 42, ['a'], undefined]) {
      expect(parseScriptRecord(raw)).toEqual({ ok: false, reason: 'not a saved script' });
    }
  });

  it.each([
    ['id', { id: 7 }],
    ['order', { order: 0 }],
    ['order', { order: 1.5 }],
    ['name', { name: '' }],
    ['name', { name: 3 }],
    ['source', { source: null }],
    ['languageVersion', { languageVersion: 0 }],
    ['languageVersion', { languageVersion: 1.5 }],
    ['seed', { seed: -1 }],
    ['seed', { seed: '1' }],
    ['lastMemory', { lastMemory: [] }],
    ['lastMemory', { lastMemory: null }],
  ])('refuses a record whose %s is invalid', (field, change) => {
    const result = parseScriptRecord({ ...validRecord, ...change });
    expect(result).toEqual({ ok: false, reason: `invalid field: ${field}` });
  });

  it('refuses a record that lacks a field entirely', () => {
    const withoutSeed = {
      id: validRecord.id,
      name: validRecord.name,
      source: validRecord.source,
      order: validRecord.order,
      languageVersion: validRecord.languageVersion,
      lastMemory: validRecord.lastMemory,
    };
    expect(parseScriptRecord(withoutSeed)).toEqual({ ok: false, reason: 'invalid field: seed' });
  });

  it('refuses memory that is not JSON: NaN, infinities, functions and non-plain objects', () => {
    const notJson = [
      { value: Number.NaN },
      { value: Number.POSITIVE_INFINITY },
      { value: () => 1 },
      { value: new Map<string, number>() },
    ];
    for (const lastMemory of notJson) {
      expect(parseScriptRecord({ ...validRecord, lastMemory })).toEqual({
        ok: false,
        reason: 'invalid field: lastMemory',
      });
    }
  });

  it('refuses a script saved by a newer language version and says to update PyBotIDE', () => {
    const result = parseScriptRecord({ ...validRecord, languageVersion: LANGUAGE_VERSION + 1 });
    expect(result).toEqual({
      ok: false,
      reason: `saved with PyBot language version ${LANGUAGE_VERSION + 1}; this IDE reads up to ${LANGUAGE_VERSION}. Update PyBotIDE to open it.`,
    });
  });

  it('accepts a seed of 0, the lowest seed a script can keep', () => {
    expect(parseScriptRecord({ ...validRecord, seed: 0 })).toEqual({
      ok: true,
      record: { ...validRecord, seed: 0 },
    });
  });

  it('keeps a script saved by an older language version, so Check runs on it again', () => {
    const older = { ...validRecord, languageVersion: 1 };
    expect(parseScriptRecord(older)).toEqual({ ok: true, record: older });
  });

  it('loads every readable script in the order given and reports each refused one without dropping it', () => {
    const loaded = loadScripts([
      { ...validRecord, id: 'b' },
      { ...validRecord, id: 'a' },
      { ...validRecord, id: 'c', languageVersion: LANGUAGE_VERSION + 1 },
      'junk',
    ]);
    expect(loaded.scripts.map((record) => record.id)).toEqual(['b', 'a']);
    expect(loaded.refused).toHaveLength(2);
    expect(loaded.refused[0]).toContain('saved with PyBot language version');
    expect(loaded.refused[1]).toBe('not a saved script');
  });

  it('round-trips any valid record through parse without change (property)', () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 40 }).filter((text) => text.trim() !== ''),
        fc.string({ maxLength: 200 }),
        fc.integer({ min: 1, max: LANGUAGE_VERSION }),
        fc.nat(),
        fc.dictionary(fc.string({ maxLength: 12 }), jsonLeaf),
        (name, source, languageVersion, seed, lastMemory) => {
          const record: ScriptRecord = {
            id: 'p',
            name,
            source,
            order: 1,
            languageVersion,
            seed,
            lastMemory,
          };
          expect(parseScriptRecord(record)).toEqual({ ok: true, record });
        }
      ),
      { numRuns: PROPERTY_RUNS }
    );
  });

  it('never throws on arbitrary stored data; every input is either a record or a refusal (property)', () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        const outcome = parseScriptRecord(raw);
        expect(outcome.ok || typeof outcome.reason === 'string').toBe(true);
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });
});
