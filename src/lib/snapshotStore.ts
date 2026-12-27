import type { GameState } from '@/engine/gameStateMachine.types';
import { requestResult, createStoreRunner } from './indexedDbStore';
import type { SnapshotInfo } from './debugShell/hostTypes';
import { exportSave } from './persistence';
import { withStorageNamespace } from './storageNamespace';

/**
 * The debug shell's snapshot slots, in their own IndexedDB database: never part of the game state
 * or a save export, so a restore cannot overwrite the slots and a new run keeps them.
 */
const DB_NAME = withStorageNamespace('space_idle_snapshots');
const STORE_NAME = 'slots';
const VERSION = 1;
const INDEX_KEY = 'index';
const jsonKey = (name: string): string => `json:${name}`;

export interface SnapshotStore {
  /** The slots as of the last read or write, so the shell can list them without waiting. */
  readonly infos: () => readonly SnapshotInfo[];
  readonly refresh: () => Promise<readonly SnapshotInfo[]>;
  /** False when the browser keeps no storage, so nothing was saved. */
  readonly save: (name: string, state: GameState, nowMs: number) => Promise<boolean>;
  /** The saved run as a save file whose clock reads `nowMs`, so a restore does not replay the time since the save. */
  readonly read: (name: string, nowMs: number) => Promise<string | null>;
  readonly remove: (name: string) => Promise<void>;
}

const isInfoList = (value: unknown): value is readonly SnapshotInfo[] => Array.isArray(value);

function infoOf(name: string, state: GameState, nowMs: number, json: string): SnapshotInfo {
  return {
    name,
    savedAtMs: nowMs,
    seed: state.originalSeed,
    elapsedSeconds: state.elapsedSeconds,
    credits: state.credits,
    bytes: json.length,
  };
}

/** The save text with its clock moved to `nowMs`; null when the text is not a save. */
function withClock(json: string, nowMs: number): string | null {
  try {
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== 'object' || parsed === null) return null;
    return JSON.stringify({ ...parsed, lastTimestampMs: nowMs });
  } catch {
    return null;
  }
}

/** A store over `factory`; with no IndexedDB (a private window) it keeps nothing. */
export function createSnapshotStore(factory: IDBFactory | undefined): SnapshotStore {
  const withStore = createStoreRunner(factory, DB_NAME, STORE_NAME, VERSION);
  let cache: readonly SnapshotInfo[] = [];
  const readIndex = async (): Promise<readonly SnapshotInfo[]> => {
    const stored = await withStore('readonly', (store) =>
      requestResult<unknown>(store.get(INDEX_KEY))
    );
    return isInfoList(stored) ? stored : [];
  };
  const writeIndex = async (infos: readonly SnapshotInfo[]): Promise<void> => {
    await withStore('readwrite', (store) => requestResult(store.put(infos, INDEX_KEY)));
    cache = infos;
  };
  const without = (infos: readonly SnapshotInfo[], name: string): SnapshotInfo[] =>
    infos.filter((info) => info.name !== name);
  return {
    infos: () => cache,
    refresh: async () => {
      cache = await readIndex();
      return cache;
    },
    save: async (name, state, nowMs) => {
      const json = exportSave(state, nowMs);
      const wrote = await withStore('readwrite', (store) =>
        requestResult(store.put(json, jsonKey(name)))
      );
      if (wrote === undefined) return false;
      const infos = without(await readIndex(), name);
      await writeIndex([infoOf(name, state, nowMs, json), ...infos]);
      return true;
    },
    read: async (name, nowMs) => {
      const stored = await withStore('readonly', (store) =>
        requestResult<unknown>(store.get(jsonKey(name)))
      );
      return typeof stored === 'string' ? withClock(stored, nowMs) : null;
    },
    remove: async (name) => {
      await withStore('readwrite', (store) => requestResult(store.delete(jsonKey(name))));
      await writeIndex(without(await readIndex(), name));
    },
  };
}
