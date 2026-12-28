import { useState } from 'react';
import { describeInstall, type InstallInfo } from '@/lib/installInfo';
import { readInstallRecord, recordRun, type RecordStorage } from '@/lib/installRecord';

/** The page's localStorage, or undefined where there is none (server rendering) or it is blocked. */
export function pageStorage(): RecordStorage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

/** Notes that `version` is running on this device now; call once at startup. */
export function recordAppRun(version: string): void {
  recordRun(pageStorage(), version, Date.now());
}

export interface AppInstall {
  readonly install: InstallInfo;
  /** Epoch ms this device first ran this version; null when it was not recorded. */
  readonly installedAt: number | null;
}

/** Server-side rendering has no page, so it sees the bundle's own root. */
function pageOf(baseUrl: string): Pick<Location, 'origin' | 'pathname'> {
  return typeof window === 'undefined'
    ? { origin: '', pathname: baseUrl }
    : { origin: window.location.origin, pathname: window.location.pathname };
}

/** Which build the page runs and when this device first ran it, read once per mount. */
export function useAppInstall(baseUrl: string = import.meta.env.BASE_URL): AppInstall {
  const [value] = useState<AppInstall>(() => ({
    install: describeInstall(baseUrl, pageOf(baseUrl)),
    installedAt: readInstallRecord(pageStorage())?.since ?? null,
  }));
  return value;
}
