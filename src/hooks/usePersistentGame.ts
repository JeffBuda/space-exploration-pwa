import { useCallback, useEffect, useRef, useState } from 'react';
import {
  gameReducer,
  createInitialGameState,
  type GameState,
  type GameAction,
} from '@/engine/gameStateMachine';
import { evaluateNewUnlocks, type MilestoneSnapshot } from '@/engine/milestoneTracker';
import type { MilestoneCounters } from '@/engine/gameStateMachine.types';
import {
  formatDiagnosticBundle,
  type StateTransitionLogEntry,
  withStateTransitionLogging,
} from '@/engine/stateLogger';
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
import { copyTextSyncSafe, type LogEntry, type RuntimeError, logStorage } from '@/lib/logStorage';
import { ACHIEVEMENTS } from '@/lib/achievements';

const SEED = 'sol-prime-001';
const DEBOUNCE_SNAPSHOT_MS = 5000;
const APP_VERSION = '1.0.0';

/** Apply backward-compatible defaults for milestones and unlockedAchievementIds. */
function ensureMilestoneDefaults(state: GameState): GameState {
  const needsMilestones = state.milestones === undefined;
  const needsUnlocked = state.unlockedAchievementIds === undefined;
  if (!needsMilestones && !needsUnlocked) return state;
  return {
    ...state,
    milestones: needsMilestones ? INITIAL_MILESTONE_COUNTERS : state.milestones,
    unlockedAchievementIds: needsUnlocked ? [] : state.unlockedAchievementIds,
  };
}

const USER_AGENT = typeof navigator !== 'undefined' ? navigator.userAgent : '';

const isStandalone = (): boolean => {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(display-mode: standalone)').matches);
};

/** Wrap the pure reducer so every discrete action is logged to the ring buffer. */
const loggedReducer = withStateTransitionLogging(gameReducer, {
  clock: () => Date.now(),
  onEntry: (entry: StateTransitionLogEntry): void => {
    logStorage.appendEntry(entry);
  },
});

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
  /** Synchronous snapshot of the in-memory log mirror (no IndexedDB await). */
  getLogSnapshotSync: () => {
    entries: readonly LogEntry[];
    errors: readonly RuntimeError[];
    initialSnapshot: unknown;
  };
  /** Copy the full filtered log buffer + Vitest replay bundle to the clipboard (synchronous, iOS-safe). */
  copyLogs: () => void;
  /** Copy the last captured error + trailing 25 transitions + Vitest bundle to the clipboard. */
  copyError: () => void;
  /** Build a Replay-First diagnostic bundle (logs or error mode). */
  getDiagnosticBundle: (mode: 'logs' | 'error') => string;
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
        let next = loggedReducer(prev, action);
        // Evaluate new achievement unlocks after every state transition.
        const snapshot: MilestoneSnapshot = {
          scannedBodyIds: next.scannedBodyIds,
          discoveredElementIds: next.discoveredElementIds,
          currentLocationId: next.currentLocationId,
          milestones: next.milestones,
          unlockedAchievementIds: next.unlockedAchievementIds,
        };
        const newUnlockedIds = evaluateNewUnlocks(snapshot, ACHIEVEMENTS);
        if (newUnlockedIds !== next.unlockedAchievementIds) {
          next = { ...next, unlockedAchievementIds: newUnlockedIds };
        }
        persistNow(next);
        if (action.type === 'RESET_NEW_RUN') {
          logStorage.resetBaseline(next);
        }
        return next;
      });
    },
    [persistNow]
  );

  // Boot: hydrate the log mirror from IndexedDB, resolve the offline delta,
  // and seed the baseline snapshot for a fresh run.
  useEffect((): (() => void) => {
    let cancelled = false;
    const boot = async (): Promise<void> => {
      void logStorage.hydrate();
      const saved = await loadSavedRun();
      if (cancelled) return;
      if (!saved) {
        logStorage.resetBaseline(createInitialGameState(SEED));
        setHydrated(true);
        return;
      }
      // Apply backward-compatible defaults for old saves missing milestones/unlockedAchievementIds.
      const hydratedState = ensureMilestoneDefaults(saved.state);
      const resolution = resolveOfflineProgression(hydratedState, Date.now(), saved.lastTimestampMs);
      // Evaluate achievements after offline progression.
      const offlineSnapshot: MilestoneSnapshot = {
        scannedBodyIds: resolution.state.scannedBodyIds,
        discoveredElementIds: resolution.state.discoveredElementIds,
        currentLocationId: resolution.state.currentLocationId,
        milestones: resolution.state.milestones,
        unlockedAchievementIds: resolution.state.unlockedAchievementIds,
      };
      const newUnlockedIds = evaluateNewUnlocks(offlineSnapshot, ACHIEVEMENTS);
      const finalState =
        newUnlockedIds !== resolution.state.unlockedAchievementIds
          ? { ...resolution.state, unlockedAchievementIds: newUnlockedIds }
          : resolution.state;
      setState(finalState);
      logStorage.resetBaseline(finalState);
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
        // Apply backward-compatible defaults for old saves missing milestones/unlockedAchievementIds.
        const hydratedState = ensureMilestoneDefaults(saved.state);
        const resolution = resolveOfflineProgression(hydratedState, Date.now(), saved.lastTimestampMs);
        // Evaluate achievements after offline progression.
        const offlineSnapshot: MilestoneSnapshot = {
          scannedBodyIds: resolution.state.scannedBodyIds,
          discoveredElementIds: resolution.state.discoveredElementIds,
          currentLocationId: resolution.state.currentLocationId,
          milestones: resolution.state.milestones,
          unlockedAchievementIds: resolution.state.unlockedAchievementIds,
        };
        const newUnlockedIds = evaluateNewUnlocks(offlineSnapshot, ACHIEVEMENTS);
        const finalState =
          newUnlockedIds !== resolution.state.unlockedAchievementIds
            ? { ...resolution.state, unlockedAchievementIds: newUnlockedIds }
            : resolution.state;
        setState(finalState);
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
    // Evaluate achievements for imported saves (backward compatibility).
    const importSnapshot: MilestoneSnapshot = {
      scannedBodyIds: restored.state.scannedBodyIds,
      discoveredElementIds: restored.state.discoveredElementIds,
      currentLocationId: restored.state.currentLocationId,
      milestones: restored.state.milestones ?? {
        totalWarpSeconds: 0,
        piratesEvadedCount: 0,
        tradesCompletedCount: 0,
        safeLandingsCount: 0,
        frontierEdgesChartedCount: 0,
        multiHopCompleted: false,
        minedExoticOrRare: false,
        visitedNonSolSystem: false,
      },
      unlockedAchievementIds: restored.state.unlockedAchievementIds ?? [],
    };
    const newUnlockedIds = evaluateNewUnlocks(importSnapshot, ACHIEVEMENTS);
    const finalState =
      newUnlockedIds !== importSnapshot.unlockedAchievementIds
        ? { ...restored.state, unlockedAchievementIds: newUnlockedIds }
        : restored.state;
    setState(finalState);
    persistRun(finalState, restored.lastTimestampMs).catch(() => {
      // IndexedDB failures are non-fatal.
    });
    return true;
  }, []);

  const bundleParams = useCallback(
    (mode: 'logs' | 'error') => {
      const snapshot = logStorage.getLogSnapshotSync();
      return {
        entries: snapshot.entries as unknown as StateTransitionLogEntry[],
        errors: snapshot.errors,
        initialSnapshot: snapshot.initialSnapshot,
        currentState: state,
        appVersion: APP_VERSION,
        userAgent: USER_AGENT,
        isStandalone: isStandalone(),
        mode,
      };
    },
    [state]
  );

  const copyLogs = useCallback((): void => {
    copyTextSyncSafe(formatDiagnosticBundle(bundleParams('logs')));
  }, [bundleParams]);

  const copyError = useCallback((): void => {
    copyTextSyncSafe(formatDiagnosticBundle(bundleParams('error')));
  }, [bundleParams]);

  const getDiagnosticBundle = useCallback(
    (mode: 'logs' | 'error'): string => formatDiagnosticBundle(bundleParams(mode)),
    [bundleParams]
  );

  return {
    state,
    dispatch,
    hydrated,
    welcomeBack,
    acknowledgeWelcomeBack,
    exportSave,
    importSave,
    getLogSnapshotSync: () => logStorage.getLogSnapshotSync(),
    copyLogs,
    copyError,
    getDiagnosticBundle,
  };
}
