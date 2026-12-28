import { afterEach, describe, expect, it, vi } from 'vitest';
import { INSTALL_RECORD_KEY, pageStorage, readInstallRecord, recordRun } from './installRecord';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      data.set(key, value);
    }),
    data,
  };
}

describe('readInstallRecord', () => {
  it('reads what recordRun stored', () => {
    const storage = memoryStorage();
    recordRun(storage, '1.0.23', 5_000);
    expect(readInstallRecord(storage)).toEqual({ version: '1.0.23', since: 5_000 });
  });

  it.each([
    ['nothing stored', undefined],
    ['text that is not JSON', 'not json'],
    ['a JSON value that is not an object', '[1,2]'],
    ['a record without a version', JSON.stringify({ since: 1 })],
    ['a record with a version that is not text', JSON.stringify({ version: 3, since: 1 })],
    ['a time that is not a number', JSON.stringify({ version: '1.0.1', since: 'x' })],
    ['a time that is not finite', '{"version":"1.0.1","since":1e999}'],
  ])('gives no record for %s', (_name, raw) => {
    const storage = memoryStorage(raw === undefined ? {} : { [INSTALL_RECORD_KEY]: raw });
    expect(readInstallRecord(storage)).toBeNull();
  });

  it('gives no record without storage or when reading it throws', () => {
    expect(readInstallRecord(undefined)).toBeNull();
    const throwing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: vi.fn(),
    };
    expect(readInstallRecord(throwing)).toBeNull();
  });
});

describe('recordRun', () => {
  it('starts the clock the first time a version runs', () => {
    const storage = memoryStorage();
    expect(recordRun(storage, '1.0.23', 5_000)).toEqual({ version: '1.0.23', since: 5_000 });
    expect(storage.setItem).toHaveBeenCalledTimes(1);
  });

  it('keeps the first time while the same version keeps running', () => {
    const storage = memoryStorage();
    recordRun(storage, '1.0.23', 5_000);
    expect(recordRun(storage, '1.0.23', 90_000)).toEqual({ version: '1.0.23', since: 5_000 });
    expect(storage.setItem).toHaveBeenCalledTimes(1);
  });

  it('restarts the clock when a different version runs', () => {
    const storage = memoryStorage();
    recordRun(storage, '1.0.23', 5_000);
    expect(recordRun(storage, '1.0.24', 90_000)).toEqual({ version: '1.0.24', since: 90_000 });
    expect(readInstallRecord(storage)).toEqual({ version: '1.0.24', since: 90_000 });
  });

  it('still answers when storage is missing or refuses the write', () => {
    expect(recordRun(undefined, '1.0.1', 7)).toEqual({ version: '1.0.1', since: 7 });
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(recordRun(full, '1.0.1', 7)).toEqual({ version: '1.0.1', since: 7 });
  });
});

describe('pageStorage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is the window localStorage when there is a window', () => {
    const localStorage = memoryStorage();
    vi.stubGlobal('window', { localStorage });
    expect(pageStorage()).toBe(localStorage);
  });

  it('is nothing without a window', () => {
    expect(pageStorage()).toBeUndefined();
  });

  it('is nothing when the browser blocks storage access', () => {
    vi.stubGlobal('window', {
      get localStorage(): never {
        throw new Error('SecurityError');
      },
    });
    expect(pageStorage()).toBeUndefined();
  });
});
