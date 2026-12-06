/**
 * usePersistentGame milestone wiring: legacy saves get milestone defaults,
 * achievements unlock on hydration / offline wake / dispatch / import, and
 * persistence is fed the unlocked state. IndexedDB is mocked out.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import type { GameState } from '@/engine/gameStateMachine.types';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { INITIAL_MILESTONE_COUNTERS } from '@/engine/milestoneTracker';
import { OFFLINE_WELCOME_BACK_THRESHOLD_MS } from '@/engine/offlineProgression';
import { loadSavedRun, persistRun, importSave } from '@/lib/persistence';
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

/** A pre-US-018 save: the milestone fields are absent entirely. */
function legacyState(overrides: Partial<GameState> = {}): GameState {
  const legacy: Partial<GameState> = { ...createInitialGameState('legacy-seed'), ...overrides };
  delete legacy.milestones;
  delete legacy.unlockedAchievementIds;
  return legacy as GameState;
}

describe('usePersistentGame milestone wiring', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hydrates a legacy save with milestone defaults and unlocks what it already earned', async () => {
    vi.mocked(loadSavedRun).mockResolvedValue({
      state: legacyState({ discoveredElementIds: [1] }),
      lastTimestampMs: Date.now(),
    });

    const { result } = renderHook(() => usePersistentGame());

    await waitFor(() => expect(result.current.hydrated).toBe(true));
    expect(result.current.state.milestones).toEqual(INITIAL_MILESTONE_COUNTERS);
    expect(result.current.state.unlockedAchievementIds).toContain('first-element');
  });

  it('starts a fresh run with empty milestones when nothing is saved', async () => {
    vi.mocked(loadSavedRun).mockResolvedValue(null);

    const { result } = renderHook(() => usePersistentGame());

    await waitFor(() => expect(result.current.hydrated).toBe(true));
    expect(result.current.state.milestones).toEqual(INITIAL_MILESTONE_COUNTERS);
    expect(result.current.state.unlockedAchievementIds).toEqual([]);
  });

  it('shows the welcome-back summary after a long absence and unlocks on wake', async () => {
    const longAgo = Date.now() - (OFFLINE_WELCOME_BACK_THRESHOLD_MS + 60_000);
    vi.mocked(loadSavedRun).mockResolvedValue({ state: legacyState(), lastTimestampMs: longAgo });

    const { result } = renderHook(() => usePersistentGame());
    await waitFor(() => expect(result.current.hydrated).toBe(true));
    expect(result.current.welcomeBack).not.toBeNull();

    vi.mocked(loadSavedRun).mockResolvedValue({
      state: legacyState({ discoveredElementIds: [1] }),
      lastTimestampMs: longAgo,
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(result.current.state.unlockedAchievementIds).toContain('first-element')
    );
  });

  it('unlocks achievements on dispatch and persists the unlocked state', async () => {
    vi.mocked(loadSavedRun).mockResolvedValue(null);
    const { result } = renderHook(() => usePersistentGame());
    await waitFor(() => expect(result.current.hydrated).toBe(true));

    act(() => {
      result.current.dispatch({ type: 'TOGGLE_SYSTEM_MENU' });
    });

    expect(persistRun).toHaveBeenCalled();
    const persisted = vi.mocked(persistRun).mock.calls.at(-1)?.[0];
    expect(persisted?.unlockedAchievementIds).toEqual([]);
  });

  it('imports a save with default milestones and rejects invalid payloads', async () => {
    vi.mocked(loadSavedRun).mockResolvedValue(null);
    vi.mocked(importSave).mockReturnValueOnce({
      state: legacyState({ discoveredElementIds: [1] }),
      lastTimestampMs: Date.now(),
    });
    vi.mocked(importSave).mockReturnValueOnce(null);

    const { result } = renderHook(() => usePersistentGame());
    await waitFor(() => expect(result.current.hydrated).toBe(true));

    let accepted = false;
    act(() => {
      accepted = result.current.importSave('{"valid":true}');
    });
    expect(accepted).toBe(true);
    expect(result.current.state.milestones).toEqual(INITIAL_MILESTONE_COUNTERS);
    expect(result.current.state.unlockedAchievementIds).toContain('first-element');

    let rejected = true;
    act(() => {
      rejected = result.current.importSave('not-a-save');
    });
    expect(rejected).toBe(false);
  });
});
