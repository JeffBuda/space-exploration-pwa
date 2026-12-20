import { describe, expect, it } from 'vitest';
import {
  LANGUAGE_VERSION,
  LIBRARY_SCHEMA_VERSION,
  newRecord,
  type ScriptRecord,
} from '../library/schema';
import { STARTER_SOURCE } from '../samples/starter';
import { LIBRARY_DATABASE, openLibrary, UPGRADE_STEPS } from './openLibrary';
import type {
  DbDatabase,
  DbFactory,
  DbObjectStore,
  DbOpenRequest,
  DbRequest,
  DbTransaction,
  DbUpgradeEvent,
} from './libraryDb';

const NO_STORAGE = 'Scripts are not saved in this browser. They last until you reload.';
const NO_EVENT: DbUpgradeEvent = Object.freeze({ oldVersion: 0 });

type Rows = Map<string, unknown>;

/** Listeners for one request or transaction; the fake delivers its events with a microtask, as a browser does. */
/** Runs after the current callbacks, without timers: the fake stays deterministic. */
function later(task: () => void): void {
  void Promise.resolve().then(task);
}

class Emitter {
  private readonly listeners = new Map<string, ((event: DbUpgradeEvent) => void)[]>();

  addEventListener(type: string, listener: (event: DbUpgradeEvent) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  emit(type: string, event: DbUpgradeEvent = NO_EVENT): void {
    (this.listeners.get(type) ?? []).forEach((listener) => listener(event));
  }
}

class FakeRequest<Result> extends Emitter implements DbRequest<Result> {
  constructor(
    readonly result: Result,
    readonly error: Error | null = null
  ) {
    super();
  }

  deliver(): void {
    this.emit(this.error === null ? 'success' : 'error');
  }
}

class FakeTransaction extends Emitter implements DbTransaction {
  error: Error | null = null;
  private pending = 0;
  private aborted = false;
  private completed = false;

  constructor(private readonly rows: Rows) {
    super();
  }

  objectStore(): DbObjectStore {
    return new FakeObjectStore(this, this.rows);
  }

  abort(): void {
    this.aborted = true;
    later(() => {
      this.emit('abort');
    });
  }

  /**
   * Delivers the request, then checks for completion after the callbacks that answer it. Those callbacks are queued
   * during delivery, so they run before the check, as a browser's promise callbacks run before it judges a transaction.
   */
  track<Result>(request: FakeRequest<Result>): FakeRequest<Result> {
    this.pending += 1;
    later(() => {
      request.deliver();
      this.pending -= 1;
      later(() => {
        this.finish();
      });
    });
    return request;
  }

  private finish(): void {
    if (this.pending === 0 && !this.aborted && !this.completed) {
      this.completed = true;
      this.emit('complete');
    }
  }
}

class FakeObjectStore implements DbObjectStore {
  constructor(
    private readonly transaction: FakeTransaction,
    private readonly rows: Rows
  ) {}

  put(value: { readonly id: string }): FakeRequest<string> {
    this.rows.set(value.id, value);
    return this.transaction.track(new FakeRequest(value.id));
  }

  get(key: string): FakeRequest<unknown> {
    return this.transaction.track(new FakeRequest<unknown>(this.rows.get(key)));
  }

  index(): { getAll(): FakeRequest<readonly unknown[]> } {
    return {
      getAll: () =>
        this.transaction.track(new FakeRequest<readonly unknown[]>([...this.rows.values()])),
    };
  }
}

class FakeDatabase implements DbDatabase {
  constructor(private readonly rows: Rows) {}

  createObjectStore(): { createIndex(): unknown } {
    return { createIndex: () => undefined };
  }

  transaction(): DbTransaction {
    return new FakeTransaction(this.rows);
  }
}

interface Backing {
  version: number;
  readonly rows: Rows;
}

/** An in-memory IndexedDB factory. Each database keeps its version and rows between opens. */
class FakeFactory implements DbFactory {
  readonly backings = new Map<string, Backing>();

  constructor(private readonly failure: Error | null = null) {}

  open(name: string, version: number): DbOpenRequest {
    const backing = this.backings.get(name) ?? { version: 0, rows: new Map<string, unknown>() };
    this.backings.set(name, backing);
    const request = new FakeRequest<DbDatabase>(new FakeDatabase(backing.rows), this.failure);
    later(() => {
      if (this.failure === null && backing.version < version) {
        request.emit('upgradeneeded', { oldVersion: backing.version });
        backing.version = version;
      }
      request.deliver();
    });
    return request;
  }

  rowsOf(name = LIBRARY_DATABASE): Rows {
    return this.backings.get(name)?.rows ?? new Map<string, unknown>();
  }
}

function storedRecord(
  id: string,
  name: string,
  overrides: Partial<ScriptRecord> = {}
): ScriptRecord {
  return { ...newRecord(id, name, STARTER_SOURCE, 2), ...overrides };
}

describe('PyBotIDE library storage', () => {
  it('has one upgrade step for every schema version after the first, so a new version cannot skip its migration', () => {
    expect(UPGRADE_STEPS).toHaveLength(LIBRARY_SCHEMA_VERSION);
  });

  it('without IndexedDB, opens a starter script that is not kept, and says so', async () => {
    const library = await openLibrary(undefined);
    expect(library.persistent).toBe(false);
    expect(library.scripts.map((record) => record.name)).toEqual(['Starter script']);
    expect(library.scripts[0]?.source).toBe(STARTER_SOURCE);
    expect(library.notices).toEqual([NO_STORAGE]);
  });

  it('without IndexedDB, writes succeed and keep nothing', async () => {
    const library = await openLibrary(undefined);
    const written = await Promise.all([
      ...library.scripts.map((record) => library.store.update(record.id, { source: 'x = 1\n' })),
      ...library.scripts.map((record) => library.store.create(record)),
    ]);
    expect(written).toEqual([undefined, undefined]);
  });

  it('a new database opens with the starter script, stored under its id', async () => {
    const factory = new FakeFactory();
    const library = await openLibrary(factory);
    expect(library.persistent).toBe(true);
    expect(library.notices).toEqual([]);
    expect(library.scripts.map((record) => record.name)).toEqual(['Starter script']);
    expect([...factory.rowsOf().keys()]).toEqual([library.scripts[0]?.id]);
  });

  it('scripts saved earlier come back on the next open, in the order they were kept', async () => {
    const factory = new FakeFactory();
    const first = await openLibrary(factory);
    await first.store.create(newRecord('second-id', 'Second', 'x = 1\n', 2));
    const reopened = await openLibrary(factory);
    expect(reopened.scripts.map((record) => record.name)).toEqual(['Starter script', 'Second']);
    expect(reopened.persistent).toBe(true);
  });

  it('a script saved by a newer language is refused with a notice, and the rest still open', async () => {
    const factory = new FakeFactory();
    await openLibrary(factory);
    factory
      .rowsOf()
      .set(
        'future-id',
        storedRecord('future-id', 'Future', { languageVersion: LANGUAGE_VERSION + 1 })
      );
    const reopened = await openLibrary(factory);
    expect(reopened.scripts.map((record) => record.name)).toEqual(['Starter script']);
    expect(reopened.notices).toHaveLength(1);
    expect(reopened.notices[0]).toMatch(/^A saved script could not be opened: /);
  });

  it('a corrupt stored record is refused with a notice, and the library still opens', async () => {
    const factory = new FakeFactory();
    await openLibrary(factory);
    factory.rowsOf().set('broken-id', { id: 'broken-id' });
    const library = await openLibrary(factory);
    expect(library.persistent).toBe(true);
    expect(library.scripts.map((record) => record.name)).toEqual(['Starter script']);
    expect(library.notices).toHaveLength(1);
  });

  it('an update keeps the source and writes only the fields it changes', async () => {
    const factory = new FakeFactory();
    const library = await openLibrary(factory);
    const starter = library.scripts[0];
    expect(starter).toBeDefined();
    await library.store.update(starter?.id ?? '', { name: 'Renamed' });
    const reopened = await openLibrary(factory);
    expect(reopened.scripts[0]).toMatchObject({
      name: 'Renamed',
      source: STARTER_SOURCE,
      languageVersion: LANGUAGE_VERSION,
    });
  });

  it('an update to a record that is no longer valid is refused, and the stored record is left alone', async () => {
    const factory = new FakeFactory();
    const library = await openLibrary(factory);
    factory.rowsOf().set('broken-id', { id: 'broken-id' });
    await expect(library.store.update('broken-id', { name: 'Renamed' })).rejects.toThrow(
      'IndexedDB transaction aborted'
    );
    expect(factory.rowsOf().get('broken-id')).toEqual({ id: 'broken-id' });
  });

  it('when the database cannot open, the IDE opens an unkept starter and says so', async () => {
    const library = await openLibrary(new FakeFactory(new Error('storage is blocked')));
    expect(library.persistent).toBe(false);
    expect(library.notices).toEqual([NO_STORAGE]);
    expect(library.scripts.map((record) => record.name)).toEqual(['Starter script']);
  });

  it('when opening throws before any request exists, the IDE opens an unkept starter and says so', async () => {
    const blocked: DbFactory = {
      open() {
        throw new Error('storage is blocked');
      },
    };
    const library = await openLibrary(blocked);
    expect(library.persistent).toBe(false);
    expect(library.notices).toEqual([NO_STORAGE]);
  });
});
