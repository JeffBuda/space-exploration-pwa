import { useCallback, useEffect, useRef, useState } from 'react';
import {
  gameReducer,
  createInitialGameState,
  type GameState,
  type GameAction,
} from '@/engine/gameStateMachine';
import {
  resolveOfflineProgression,
  type OfflineResolution,
  OFFLINE_WELCOME_BACK_THRESHOLD_MS,
} from '@/engine/offlineProgression';
import {
  exportSave as exportSaveGame,
  importSave as importSaveGame,
  loadSavedRun,
  persistRun,
} from '@/lib/persistence';

const SEED = 'sol-prime-001';
const DEBOUNCE_SNAPSHOT_MS = 5000;

export interface UsePersistentGameReturn {
  state: GameState;
  dispatch: (action: GameAction) => void;
  /** True once the initial IndexedDB hydration has finished. */
  hydrated: boolean;
  /** Unacknowledged offline resolution waiting for the player to resume. */
  welcomeBack: OfflineResolution | null;
  /** Dismiss the WelcomeBackModal and continue onto the resolved screen. */
  acknowledgeWelcomeBack: () => void;
  /** JSON payload for Export Save (the shell downloads/copies it). */
  exportSave: () => string;
  /** Validate + replace state with an imported save. False on invalid payload. */
  importSave: (json: string) => boolean;
}

/**
 * Persistence + page-visibility lifecycle for a single run.
 *
 * Hydrates `GameState` from `space_idle_db` on mount, resolves the offline
 * delta immediately, persists on `pagehide`/`visibilitychange=hidden`,
 * re-resolves on `visibilitychange=visible`, and snapshots debounced every
 * 5s while visible so force-closed iOS PWA sessions lose minimal time.
 * Engine stays pure — all Date/IndexedDB access lives in this hook and the db
 * layer.
 */
export function usePersistentGame(): UsePersistentGameReturn {
  const [state, setState] = useState<GameState>(createInitialGameState(SEED));
  const [hydrated, setHydrated] = useState(false);
  const [welcomeBack, setWelcomeBack] = useState<OfflineResolution | null>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistNow = useCallback((next: GameState): void => {
    persistRun(next, Date.now()).catch(() => {
      // IndexedDB failures are non-fatal: the run continues in memory.
    });
  }, []);

  const dispatch = useCallback(
    (action: GameAction): void => {
      setState((prev: GameState): GameState => {
        const next = gameReducer(prev, action);
        persistNow(next);
        return next;
      });
    },
    [persistNow]
  );

  // Boot: hydrate from IndexedDB and resolve the offline delta immediately.
  useEffect((): (() => void) => {
    let cancelled = false;
    const boot = async (): Promise<void> => {
      const saved = await loadSavedRun();
      if (cancelled) return;
      if (!saved) {
        setHydrated(true);
        return;
      }
      const resolution = resolveOfflineProgression(saved.state, Date.now(), saved.lastTimestampMs);
      setState(resolution.state);
      if (resolution.showWelcomeBack) setWelcomeBack(resolution);
      setHydrated(true);
    };
    boot();
    return () => {
      cancelled = true;
    };
  }, []);

  // Page visibility lifecycle: persist on hide, resolve + welcome back on show.
  useEffect((): (() => void) => {
    const resolveOnWake = async (): Promise<void> => {
      const saved = await loadSavedRun();
      if (!saved) return;
      const elapsedMs = Date.now() - saved.lastTimestampMs;
      if (elapsedMs > OFFLINE_WELCOME_BACK_THRESHOLD_MS) {
        const resolution = resolveOfflineProgression(state, Date.now(), saved.lastTimestampMs);
        setState(resolution.state);
        if (resolution.showWelcomeBack) setWelcomeBack(resolution);
      }
    };

    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') {
        persistRun(state, Date.now()).catch(() => {
          // IndexedDB failures are non-fatal.
        });
      } else {
        resolveOnWake();
      }
    };

    const handlePageHide = (): void => {
      persistRun(state, Date.now()).catch(() => {
        // IndexedDB failures are non-fatal.
      });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return (): void => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [state]);

  // Debounced snapshot while visible: force-closed sessions lose <= one interval.
  useEffect((): (() => void) | void => {
    if (document.visibilityState !== 'visible') return;
    if (debounceTimer.current !== null) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout((): void => {
      persistRun(state, Date.now()).catch(() => {
        // IndexedDB failures are non-fatal.
      });
      debounceTimer.current = null;
    }, DEBOUNCE_SNAPSHOT_MS);
    return (): void => {
      if (debounceTimer.current !== null) clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    };
  }, [state]);

  const acknowledgeWelcomeBack = useCallback((): void => {
    setWelcomeBack(null);
  }, []);

  const exportSave = useCallback((): string => {
    return exportSaveGame(state, Date.now());
  }, [state]);

  const importSave = useCallback((json: string): boolean => {
    const restored = importSaveGame(json);
    if (!restored) return false;
    setState(restored.state);
    persistRun(restored.state, restored.lastTimestampMs).catch(() => {
      // IndexedDB failures are non-fatal.
    });
    return true;
  }, []);

  return {
    state,
    dispatch,
    hydrated,
    welcomeBack,
    acknowledgeWelcomeBack,
    exportSave,
    importSave,
  };
}
