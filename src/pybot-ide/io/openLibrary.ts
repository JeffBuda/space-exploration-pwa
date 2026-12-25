import {
  applyPatch,
  LIBRARY_SCHEMA_VERSION,
  loadScripts,
  newRecord,
  parseScriptRecord,
  type ScriptRecord,
} from '../library/schema';
import type { OpenedLibrary, ScriptStore } from '../library/scriptStore';
import { STARTER_SOURCE } from '../samples/starter';
import { newScriptId } from './browser';
import { ideDatabaseName } from './databaseName';
import type { DbDatabase, DbFactory, DbOpenRequest, DbRequest, DbTransaction } from './libraryDb';

export const LIBRARY_DATABASE = 'pybot-ide';
export const SCRIPTS_STORE = 'scripts';
const ORDER_INDEX = 'byOrder';
const STARTER_NAME = 'Starter script';
const NO_STORAGE = 'Scripts are not saved in this browser. They last until you reload.';

/** Step `n` upgrades the database from version `n` to `n + 1`. Versions are only ever added to the end. */
export const UPGRADE_STEPS: readonly ((database: DbDatabase) => void)[] = Object.freeze([
  (database: DbDatabase) => {
    database.createObjectStore(SCRIPTS_STORE, { keyPath: 'id' }).createIndex(ORDER_INDEX, 'order');
  },
]);

const starterRecord = (): ScriptRecord => newRecord(newScriptId(), STARTER_NAME, STARTER_SOURCE, 1);

const unkeptStore: ScriptStore = Object.freeze({
  create: () => Promise.resolve(),
  update: () => Promise.resolve(),
});

function withoutStorage(): OpenedLibrary {
  return {
    store: unkeptStore,
    scripts: [starterRecord()],
    persistent: false,
    notices: [NO_STORAGE],
  };
}

/** Resolves with a usable library in every case: storage that fails opens an unkept starter, never an error. */
export function openLibrary(factory: DbFactory | undefined): Promise<OpenedLibrary> {
  if (factory === undefined) {
    return Promise.resolve(withoutStorage());
  }
  return Promise.resolve()
    .then(() => openDatabase(factory))
    .then(openFrom)
    .catch(() => withoutStorage());
}

function openFrom(database: DbDatabase): Promise<OpenedLibrary> {
  const store = indexedDbStore(database);
  return readStored(database).then((stored) => {
    const loaded = loadScripts(stored);
    const notices = loaded.refused.map((reason) => `A saved script could not be opened: ${reason}`);
    if (loaded.scripts.length > 0) {
      return { store, scripts: loaded.scripts, persistent: true, notices };
    }
    const starter = starterRecord();
    return store.create(starter).then(() => ({
      store,
      scripts: [starter],
      persistent: true,
      notices,
    }));
  });
}

/** Each upgrade step runs once, in order, from the version the browser already holds. */
function upgrade(database: DbDatabase, fromVersion: number): void {
  UPGRADE_STEPS.slice(fromVersion).forEach((step) => step(database));
}

function openDatabase(factory: DbFactory): Promise<DbDatabase> {
  const request: DbOpenRequest = factory.open(
    ideDatabaseName(LIBRARY_DATABASE),
    LIBRARY_SCHEMA_VERSION
  );
  request.addEventListener('upgradeneeded', (event) => {
    upgrade(request.result, event.oldVersion);
  });
  return settle(request);
}

/** Reads the library in its order, which the `byOrder` index keeps. */
function readStored(database: DbDatabase): Promise<readonly unknown[]> {
  const transaction = database.transaction(SCRIPTS_STORE, 'readonly');
  return settle(transaction.objectStore(SCRIPTS_STORE).index(ORDER_INDEX).getAll());
}

/**
 * Each write is its own transaction, and transactions on one store run in the order they were created, so the
 * last write to an id is the one kept. An update reads and writes in one transaction, so it cannot lose a rename.
 */
function indexedDbStore(database: DbDatabase): ScriptStore {
  return {
    create(record) {
      const transaction = database.transaction(SCRIPTS_STORE, 'readwrite');
      transaction.objectStore(SCRIPTS_STORE).put(record);
      return finished(transaction);
    },
    update(id, patch) {
      const transaction = database.transaction(SCRIPTS_STORE, 'readwrite');
      const objects = transaction.objectStore(SCRIPTS_STORE);
      settle(objects.get(id)).then(
        (stored) => {
          const outcome = parseScriptRecord(stored);
          if (outcome.ok) {
            objects.put(applyPatch(outcome.record, patch));
          } else {
            transaction.abort();
          }
        },
        () => undefined
      );
      return finished(transaction);
    },
  };
}

function settle<Result>(request: DbRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    request.addEventListener('success', () => {
      resolve(request.result);
    });
    request.addEventListener('error', () => {
      reject(request.error ?? new Error('IndexedDB request failed'));
    });
  });
}

function finished(transaction: DbTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.addEventListener('complete', () => {
      resolve();
    });
    transaction.addEventListener('abort', () => {
      reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
    });
  });
}
