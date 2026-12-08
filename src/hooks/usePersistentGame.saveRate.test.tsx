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

const tick = (seconds: number) =>
  ({ type: 'TICK', payload: { deltaMs: seconds * 1000, deltaSeconds: seconds } }) as const;

async function hydratedHook() {
  vi.mocked(loadSavedRun).mockResolvedValue({
    state: createInitialGameState('save-rate'),
    lastTimestampMs: Date.now(),
  });
  const hook = renderHook(() => usePersistentGame());
  await waitFor(() => expect(hook.result.current.hydrated).toBe(true));
  vi.mocked(persistRun).mockClear();
  return hook;
}

describe('usePersistentGame save rate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('saves a burst of ticks at most once per interval', async () => {
    const { result } = await hydratedHook();
    for (let i = 0; i < 20; i += 1) {
      act(() => result.current.dispatch(tick(0.016)));
      act(() => {
        vi.advanceTimersByTime(80);
      });
    }
    expect(persistRun).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(persistRun).toHaveBeenCalledTimes(2);
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(persistRun).toHaveBeenCalledTimes(2);
  });

  it('saves the latest state after the interval when only ticks arrived', async () => {
    const { result } = await hydratedHook();
    act(() => result.current.dispatch(tick(1)));
    act(() => result.current.dispatch(tick(1)));
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    const saved = vi.mocked(persistRun).mock.calls.at(-1)?.[0];
    expect(saved?.elapsedSeconds).toBe(2);
  });

  it('saves a discrete action right after it commits', async () => {
    const { result } = await hydratedHook();
    act(() => result.current.dispatch(tick(1)));
    vi.mocked(persistRun).mockClear();
    act(() => result.current.dispatch({ type: 'TOGGLE_SYSTEM_MENU' }));
    expect(persistRun).toHaveBeenCalledTimes(1);
  });

  it('saves the latest state when the page is hidden', async () => {
    const { result } = await hydratedHook();
    act(() => result.current.dispatch(tick(3)));
    vi.mocked(persistRun).mockClear();
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(persistRun).toHaveBeenCalledTimes(1);
    expect(vi.mocked(persistRun).mock.calls[0]?.[0].elapsedSeconds).toBe(3);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });
});
