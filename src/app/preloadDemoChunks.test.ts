import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  preloadGamePanels: vi.fn(() => Promise.resolve()),
  preloadMinigameUis: vi.fn(() => Promise.resolve()),
}));

vi.mock('@/components/layout/drawer/gamePanelLoaders', () => ({
  preloadGamePanels: mocks.preloadGamePanels,
}));
vi.mock('@/minigames/ui.index', () => ({
  preloadMinigameUis: mocks.preloadMinigameUis,
}));

import { scheduleDemoChunkPreload } from './preloadDemoChunks';

type IdleCallback = (deadline: { didTimeout: boolean }) => void;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  mocks.preloadGamePanels.mockClear();
  mocks.preloadMinigameUis.mockClear();
});

describe('scheduleDemoChunkPreload', () => {
  it('warms the panels and minigame chunks at browser idle', () => {
    let idleCallback: IdleCallback | undefined;
    vi.stubGlobal('requestIdleCallback', (callback: IdleCallback) => {
      idleCallback = callback;
      return 7;
    });
    vi.stubGlobal('cancelIdleCallback', vi.fn());
    const cancel = scheduleDemoChunkPreload();
    expect(mocks.preloadGamePanels).not.toHaveBeenCalled();
    idleCallback?.({ didTimeout: false });
    expect(mocks.preloadGamePanels).toHaveBeenCalledOnce();
    expect(mocks.preloadMinigameUis).toHaveBeenCalledOnce();
    cancel();
    expect(globalThis.cancelIdleCallback).toHaveBeenCalledWith(7);
  });

  it('does not warm after cancellation', () => {
    let idleCallback: IdleCallback | undefined;
    vi.stubGlobal('requestIdleCallback', (callback: IdleCallback) => {
      idleCallback = callback;
      return 9;
    });
    vi.stubGlobal('cancelIdleCallback', vi.fn());
    const cancel = scheduleDemoChunkPreload();
    cancel();
    idleCallback?.({ didTimeout: false });
    expect(mocks.preloadGamePanels).not.toHaveBeenCalled();
  });
});
