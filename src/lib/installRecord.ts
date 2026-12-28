import { isRecord } from '@/lib/records';
import { withStorageNamespace } from '@/lib/storageNamespace';

export const INSTALL_RECORD_KEY = withStorageNamespace('space-exploration:app-install-v1');

/** Which version this device ran last and when it first ran it (epoch ms). */
export interface InstallRecord {
  readonly version: string;
  readonly since: number;
}

type RecordStorage = Pick<Storage, 'getItem' | 'setItem'>;

function parseRecord(raw: string | null): InstallRecord | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value)) return null;
    const { version, since } = value;
    const valid =
      typeof version === 'string' && typeof since === 'number' && Number.isFinite(since);
    return valid ? { version, since } : null;
  } catch {
    return null;
  }
}

/** The page's localStorage, or undefined where there is none (server rendering) or it is blocked. */
export function pageStorage(): RecordStorage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function readInstallRecord(storage: RecordStorage | undefined): InstallRecord | null {
  try {
    return storage ? parseRecord(storage.getItem(INSTALL_RECORD_KEY)) : null;
  } catch {
    return null;
  }
}

/**
 * Notes that `version` is running now. The record keeps the first time this device ran that
 * version, which is when it was installed or updated: the browser does not say when a service
 * worker took over. Without usable storage the time is only good until the app closes.
 */
export function recordRun(
  storage: RecordStorage | undefined,
  version: string,
  nowMs: number
): InstallRecord {
  const stored = readInstallRecord(storage);
  if (stored?.version === version) return stored;
  const fresh: InstallRecord = { version, since: nowMs };
  try {
    storage?.setItem(INSTALL_RECORD_KEY, JSON.stringify(fresh));
  } catch {
    // Storage is full or blocked (private mode): the time is not remembered past this launch.
  }
  return fresh;
}
