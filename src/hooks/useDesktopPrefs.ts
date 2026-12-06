import { useCallback, useState } from 'react';
import {
  clampSplitPercent,
  DEFAULT_DESKTOP_PREFS,
  DESKTOP_PREFS_STORAGE_KEY,
  parseDesktopPrefs,
  type DesktopPrefs,
} from '@/lib/desktopPrefs';

function readStored(): DesktopPrefs {
  try {
    return parseDesktopPrefs(window.localStorage.getItem(DESKTOP_PREFS_STORAGE_KEY));
  } catch {
    return DEFAULT_DESKTOP_PREFS;
  }
}

function writeStored(prefs: DesktopPrefs): void {
  try {
    window.localStorage.setItem(DESKTOP_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage may be unavailable (private mode); the preference just won't persist.
  }
}

export interface DesktopPrefsApi {
  prefs: DesktopPrefs;
  setSplitPercent: (percent: number) => void;
  setDensity: (density: DesktopPrefs['density']) => void;
  reset: () => void;
}

/** Layout-only desktop preferences, persisted to localStorage. Never touches game state. */
export function useDesktopPrefs(): DesktopPrefsApi {
  const [prefs, setPrefs] = useState<DesktopPrefs>(readStored);
  const update = useCallback((next: DesktopPrefs) => {
    setPrefs(next);
    writeStored(next);
  }, []);
  return {
    prefs,
    setSplitPercent: (percent) => update({ ...prefs, splitPercent: clampSplitPercent(percent) }),
    setDensity: (density) => update({ ...prefs, density }),
    reset: () => update(DEFAULT_DESKTOP_PREFS),
  };
}
