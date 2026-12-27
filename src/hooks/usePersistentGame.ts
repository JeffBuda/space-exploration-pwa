import { useCallback, useEffect, useRef, useState } from 'react';
import { createInitialGameState, type GameState, type GameAction } from '@/engine/gameStateMachine';
import { INITIAL_MILESTONE_COUNTERS } from '@/engine/milestoneTracker';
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
import { APP_VERSION } from '@/lib/appVersion';
import { withUnlockedAchievements } from '@/lib/achievements';
import { createSaveScheduler, type SaveScheduler } from '@/lib/saveScheduler';
import { withStorageNamespace } from '@/lib/storageNamespace';
import { gameHackBotTurns, gameReducer } from '@/game/gameReducer';
import { hydratePyBotConsole } from '@/lib/pybotConsole';
import { hydratePyBotLibrary } from '@/lib/pybotLibrary';
import {
  configurePyBotVmLogStorage,
  hydratePyBotVmLog,
  type PyBotVmLogStorageAdapter,
} from '@/lib/pybotVmLog';
import { drivePyBot, isPyBotWaiting } from './pybotDriver';
import { createPyBotOfflineAdvancer } from '@/lib/pybotOfflineRunner';
import { createPyBotProbeTurnEvaluator } from '@/lib/pybotProbeRunner';

const VM_LOG_DB = withStorageNamespace('pybot_vmlog_db');
const VM_LOG_STORE = 'entries';
const VM_LOG_KEY = 'ring';

function createIndexedDbVmLogAdapter(): PyBotVmLogStorageAdapter {
  const open = (): Promise<IDBDatabase | null> => {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise((resolve) => {
      const req = indexedDB.open(VM_LOG_DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(VM_LOG_STORE)) {
          req.result.createObjectStore(VM_LOG_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
  };
  return {
    load: () =>
      open().then((db) => {
        if (!db) return null;
        return new Promise((resolve) => {
          const tx = db.transaction(VM_LOG_STORE, 'readonly');
          const req = tx.objectStore(VM_LOG_STORE).get(VM_LOG_KEY);
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : null);
          req.onerror = () => resolve(null);
          tx.oncomplete = () => db.close();
          tx.onerror = () => resolve(null);
        });
      }),
    save: (ring) => {
      void open().then((db) => {
        if (!db) return;
        const tx = db.transaction(VM_LOG_STORE, 'readwrite');
        tx.objectStore(VM_LOG_STORE).put(ring, VM_LOG_KEY);
        tx.oncomplete = () => db.close();
      });
    },
  };
}

/** Mirror offline contract expiries into the Log (as one big TICK) so the Log tab can alert on them. */
function logOfflineContractExpiries(resolution: OfflineResolution, before: GameState): void {
  const expired = resolution.summary.expiredContracts;
  if (!expired || expired.length === 0) return;
  const last = logStorage.getLogSnapshotSync().entries.at(-1);
  logStorage.appendEntry({
    seq: (last?.seq ?? 0) + 1,
    timestampMs: Date.now(),
    action: {
      type: 'TICK',
      payload: { deltaMs: resolution.elapsedMs, deltaSeconds: resolution.elapsedSeconds },
    },
    fromPhase: before.gamePhase,
    toPhase: resolution.state.gamePhase,
    stateDiff: {
      recentExpiredContracts: {
        prev: before.recentExpiredContracts,
        next: resolution.state.recentExpiredContracts,
      },
    },
  });
}

const SEED = 'sol-prime-001';
const SAVE_INTERVAL_MS = 2000;
/** Actions that fire often and cost little to lose, so their saves wait for the interval. */
const NON_URGENT_ACTIONS: ReadonlySet<GameAction['type']> = new Set(['TICK', 'TIME_SKIP_CLICK']);

/** Apply backward-compatible defaults for milestones and unlockedAchievementIds. */
function ensureMilestoneDefaults(state: GameState): GameState {
  // Saves from before these fields existed lack them, whatever the current type says.
  const legacy: Partial<GameState> = state;
  const needsMilestones = legacy.milestones === undefined;
  const needsUnlocked = legacy.unlockedAchievementIds === undefined;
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
  return 'matchMedia' in window && window.matchMedia('(display-mode: standalone)').matches;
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
 * re-resolves on `visibilitychange=visible`, and saves at once after a discrete
 * action but at most once per `SAVE_INTERVAL_MS` for ticks, so force-closed iOS
 * PWA sessions lose little time.
 * Engine stays pure — all Date/IndexedDB access lives in this hook and the db
 * layer.
 */
export function usePersistentGame(): UsePersistentGameReturn {
  const [state, setState] = useState<GameState>(createInitialGameState(SEED));
  const [hydrated, setHydrated] = useState(false);
  const [welcomeBack, setWelcomeBack] = useState<OfflineResolution | null>(null);
  const stateRef = useRef(state);
  const urgentSaveRef = useRef(false);
  const schedulerRef = useRef<SaveScheduler<GameState> | null>(null);
  const baselineSavedRef = useRef(false);
  // Mirrors `hydrated` for callbacks that must stay stable (dispatch). The tick loop dispatches
  // TICK on the pristine pre-hydration state; persisting that would wipe the real save.
  const hydratedRef = useRef(false);
  useEffect((): void => {
    hydratedRef.current = hydrated;
  }, [hydrated]);

  const persistNow = useCallback((next: GameState): void => {
    if (!hydratedRef.current) return;
    persistRun(next, Date.now()).catch(() => {
      // IndexedDB failures are non-fatal: the run continues in memory.
    });
  }, []);

  const dispatch = useCallback((action: GameAction): void => {
    if (!NON_URGENT_ACTIONS.has(action.type)) urgentSaveRef.current = true;
    setState((prev: GameState): GameState => {
      // Achievements unlock on every state transition.
      const next = withUnlockedAchievements(loggedReducer(prev, action));
      if (action.type === 'RESET_NEW_RUN' || action.type === 'DEBUG_NEW_RUN') {
        logStorage.resetBaseline(next);
      }
      return next;
    });
  }, []);

  useEffect((): (() => void) => {
    const scheduler = createSaveScheduler<GameState>({
      save: persistNow,
      intervalMs: SAVE_INTERVAL_MS,
    });
    schedulerRef.current = scheduler;
    return (): void => {
      scheduler.cancel();
      schedulerRef.current = null;
    };
  }, [persistNow]);

  useEffect((): void => {
    stateRef.current = state;
    const waiting = isPyBotWaiting(state, welcomeBack !== null);
    // Effect-free AutoPylot driver runs on the shared tick/wake path (zero new hooks or effects).
    drivePyBot(state, dispatch, waiting);
  }, [state, welcomeBack, dispatch]);

  const saveNow = useCallback((): void => {
    schedulerRef.current?.cancel();
    persistNow(stateRef.current);
  }, [persistNow]);

  // Boot: hydrate the log mirror from IndexedDB, resolve the offline delta,
  // and seed the baseline snapshot for a fresh run.
  useEffect((): (() => void) => {
    let cancelled = false;
    const boot = async (): Promise<void> => {
      const hydration = logStorage.hydrate().catch(() => {
        // A missing log mirror is non-fatal.
      });
      void hydratePyBotLibrary();
      void hydratePyBotConsole();
      const vmLogAdapter = createIndexedDbVmLogAdapter();
      configurePyBotVmLogStorage(vmLogAdapter);
      void hydratePyBotVmLog(vmLogAdapter);
      const saved = await loadSavedRun();
      if (cancelled) return;
      if (!saved) {
        logStorage.resetBaseline(createInitialGameState(SEED));
        setHydrated(true);
        return;
      }
      // Old saves may lack milestones/unlockedAchievementIds; default them before resolving.
      const hydratedState = ensureMilestoneDefaults(saved.state);
      const resolution = resolveOfflineProgression(
        hydratedState,
        Date.now(),
        saved.lastTimestampMs,
        false,
        createPyBotProbeTurnEvaluator(hydratedState, () => Date.now()),
        createPyBotOfflineAdvancer(),
        gameHackBotTurns
      );
      const finalState = withUnlockedAchievements(resolution.state);
      setState(finalState);
      await hydration;
      logOfflineContractExpiries(resolution, saved.state);
      logStorage.resetBaseline(finalState);
      if (resolution.showWelcomeBack) setWelcomeBack(resolution);
      setHydrated(true);
    };
    void boot();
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
        const hydratedState = ensureMilestoneDefaults(saved.state);
        const resolution = resolveOfflineProgression(
          hydratedState,
          Date.now(),
          saved.lastTimestampMs,
          false,
          createPyBotProbeTurnEvaluator(hydratedState, () => Date.now()),
          createPyBotOfflineAdvancer(),
          gameHackBotTurns
        );
        setState(withUnlockedAchievements(resolution.state));
        logOfflineContractExpiries(resolution, stateRef.current);
        if (resolution.showWelcomeBack) setWelcomeBack(resolution);
      }
    };

    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') {
        saveNow();
      } else {
        void resolveOnWake();
      }
    };

    const handlePageHide = (): void => {
      saveNow();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return (): void => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [saveNow]);

  // The loaded run is already on disk, so the first hydrated state is a baseline, not a save.
  useEffect((): void => {
    if (!hydrated || document.visibilityState !== 'visible') return;
    const urgent = urgentSaveRef.current;
    urgentSaveRef.current = false;
    if (!baselineSavedRef.current) {
      baselineSavedRef.current = true;
      return;
    }
    schedulerRef.current?.schedule(state, urgent);
  }, [state, hydrated]);

  const acknowledgeWelcomeBack = useCallback((): void => {
    setWelcomeBack(null);
  }, []);

  const exportSave = useCallback((): string => {
    return exportSaveGame(state, Date.now());
  }, [state]);

  const importSave = useCallback((json: string): boolean => {
    const restored = importSaveGame(json);
    if (!restored) return false;
    // Imported saves may predate milestones; default them, then unlock what they already earned.
    const finalState = withUnlockedAchievements(ensureMilestoneDefaults(restored.state));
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
