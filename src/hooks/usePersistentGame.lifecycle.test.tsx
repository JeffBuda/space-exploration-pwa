/**
 * usePersistentGame lifecycle persistence: a pagehide / hidden event that fires before the
 * saved run has been loaded (e.g. a reload right after launch) must never write the pristine
 * pre-hydration state over the real save. IndexedDB is mocked out.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { loadSavedRun, persistRun } from '@/lib/persistence';
import { usePersistentGame } from './usePersistentGame';

vi.mock('@/lib/persistence', () => ({
  exportSave: vi.fn(() => '{}'),
  importSave: vi.fn(),
  loadSavedRun: vi.fn(),
  persistRun: vi.fn(() => Promise.resolve()),
}));

vi.mock('@/lib/logStorage', () => ({
  logStorage: {
    hydrate: vi.fn(() => Promise.resolve()),
    resetBaseline: vi.fn(),
    appendEntry: vi.fn(),
    getLogSnapshotSync: vi.fn(() => ({ entries: [], errors: [], initialSnapshot: null })),
  },
  copyTextSyncSafe: vi.fn(),
}));

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
}

describe('usePersistentGame lifecycle persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    setVisibility('visible');
  });

  it('does not persist on pagehide or hidden before hydration finishes, then does', async () => {
    let finishLoad: (value: Awaited<ReturnType<typeof loadSavedRun>>) => void = () => undefined;
    vi.mocked(loadSavedRun).mockReturnValue(
      new Promise((resolve) => {
        finishLoad = resolve;
      })
    );
    const { result } = renderHook(() => usePersistentGame());
    expect(result.current.hydrated).toBe(false);

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
      setVisibility('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(persistRun).not.toHaveBeenCalled();

    await act(async () => {
      finishLoad({ state: createInitialGameState('saved-run'), lastTimestampMs: Date.now() });
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.hydrated).toBe(true));

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(persistRun).toHaveBeenCalledTimes(1);
    expect(vi.mocked(persistRun).mock.calls[0]?.[0].originalSeed).toBe('saved-run');

    act(() => {
      setVisibility('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(persistRun).toHaveBeenCalledTimes(2);
  });

  it('does not persist dispatched actions (the tick loop) before hydration finishes', async () => {
    let finishLoad: (value: Awaited<ReturnType<typeof loadSavedRun>>) => void = () => undefined;
    vi.mocked(loadSavedRun).mockReturnValue(
      new Promise((resolve) => {
        finishLoad = resolve;
      })
    );
    const { result } = renderHook(() => usePersistentGame());

    act(() => {
      result.current.dispatch({ type: 'TOGGLE_SYSTEM_MENU' });
    });
    expect(persistRun).not.toHaveBeenCalled();

    await act(async () => {
      finishLoad(null);
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.hydrated).toBe(true));
    act(() => {
      result.current.dispatch({ type: 'TOGGLE_SYSTEM_MENU' });
    });
    expect(persistRun).toHaveBeenCalledTimes(1);
  });
});
