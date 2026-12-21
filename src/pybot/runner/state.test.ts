import { describe, expect, it } from 'vitest';
import { emptyMemory } from '../vm/memory';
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
import {
  activatePyBot,
  canonicalJson,
  createIdlePyBot,
  deactivatePyBot,
  jsonToValue,
  memoryKeySizes,
  pausePyBot,
  resumePyBot,
  valueToJson,
  withOfflineSeconds,
} from './state';

describe('memory JSON conversion', () => {
  it('round-trips JSON types while preserving ints vs floats', () => {
    const original = {
      count: 42,
      ratio: 1.5,
      ok: true,
      note: 'sol',
      missing: null,
      items: [1, 2.25, 'x', false, null],
      nested: { a: 1, b: 'two' },
    };
    const vmVal = jsonToValue(original);
    expect(vmVal.type).toBe('dict');
    if (vmVal.type === 'dict') {
      expect(vmVal.entries.get('count')).toEqual(intValue(42));
      expect(vmVal.entries.get('ratio')).toEqual(floatValue(1.5));
    }
    expect(valueToJson(vmVal)).toEqual(original);
  });

  it('converts empty dict and emptyMemory cleanly', () => {
    expect(valueToJson(emptyMemory())).toEqual({});
    expect(jsonToValue({})).toEqual(emptyMemory());
    expect(valueToJson(NONE)).toEqual({});
  });

  it('computes UTF-8 byte sizes per top-level key sorted largest first', () => {
    const mem = dictValue(
      new Map<DictKey, Value>([
        ['a', intValue(1)],
        ['big', strValue('héllo world')],
        ['flag', boolValue(true)],
        ['arr', listValue([intValue(1), floatValue(Number.NaN)])],
      ])
    );
    const sizes = memoryKeySizes(mem);
    expect(sizes[0].key).toBe('big');
    expect(sizes[0].bytes).toBe(new TextEncoder().encode(JSON.stringify('héllo world')).length);
    expect(sizes.find((s) => s.key === 'a')?.bytes).toBe(1);
    expect(sizes.find((s) => s.key === 'flag')?.bytes).toBe(4);
  });

  it('canonicalJson is independent of object key insertion order', () => {
    expect(canonicalJson({ b: 2, a: { y: 1, x: 0 } })).toBe(
      canonicalJson({ a: { x: 0, y: 1 }, b: 2 })
    );
  });
});

describe('PyBotState lifecycle transitions', () => {
  it('activates, preserves or resets memory, pauses, resumes, deactivates', () => {
    const idle = createIdlePyBot(7);
    expect(idle.mode).toBe('IDLE');
    expect(idle.rng.words.length).toBe(624);

    const active = activatePyBot(idle, {
      scriptId: 's1',
      scriptName: 'Miner',
      source: 'def main():\n    return None\n',
      languageVersion: 1,
      nowSeconds: 12,
    });
    expect(active.mode).toBe('ACTIVE');
    expect(active.nextHeartbeatAtSeconds).toBe(12);

    const withMem = { ...active, memory: { seen: 1 } };
    const reactivatedKeep = activatePyBot(withMem, {
      scriptId: 's2',
      scriptName: 'Miner 2',
      source: 'def main():\n    return None\n',
      languageVersion: 1,
    });
    expect(reactivatedKeep.memory).toEqual({ seen: 1 });

    const reactivatedReset = activatePyBot(withMem, {
      scriptId: 's2',
      scriptName: 'Miner 2',
      source: 'def main():\n    return None\n',
      languageVersion: 1,
      resetMemory: true,
    });
    expect(reactivatedReset.memory).toEqual({});

    const paused = pausePyBot(active);
    expect(paused.mode).toBe('PAUSED');
    expect(pausePyBot(idle)).toBe(idle);

    const resumed = resumePyBot(paused);
    expect(resumed.mode).toBe('ACTIVE');
    expect(resumePyBot(idle)).toBe(idle);

    const faulted = {
      ...active,
      mode: 'FAULT' as const,
      fault: {
        kind: 'ValueError' as const,
        message: 'bad',
        line: 1,
        col: 1,
        stack: [],
        memoryKeys: [],
      },
    };
    expect(resumePyBot(faulted).mode).toBe('ACTIVE');
    expect(resumePyBot(faulted).fault).toBeNull();

    const off = deactivatePyBot(withMem);
    expect(off.mode).toBe('IDLE');
    expect(off.memory).toEqual({ seen: 1 });
  });

  it('clamps invalid offlineSeconds to 0', () => {
    const idle = createIdlePyBot(0);
    expect(withOfflineSeconds(idle, 45).offlineSeconds).toBe(45);
    expect(withOfflineSeconds(idle, -10).offlineSeconds).toBe(0);
    expect(withOfflineSeconds(idle, Number.NaN).offlineSeconds).toBe(0);
  });
});
