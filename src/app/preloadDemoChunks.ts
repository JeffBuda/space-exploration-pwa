import { preloadHudMenuPanels } from '@/components/layout/drawer/hudMenuPanelLoaders';
import { preloadMinigameUis } from '@/minigames/ui.index';

/**
 * Warms the Developer-menu panels and every minigame screen after first paint,
 * so the fresh-device demo path (intro → ⋯ → Developer → Practice) never waits
 * on a chunk fetch. Runs at browser idle (immediately where idle callbacks are
 * unavailable) and is fully cancellable on unmount; a failed warm-up is
 * swallowed — the loaders retry on first real use.
 */
export function scheduleDemoChunkPreload(): () => void {
  let cancelled = false;
  const warm = () => {
    if (cancelled) return;
    void preloadHudMenuPanels();
    void preloadMinigameUis();
  };
  if (typeof globalThis.requestIdleCallback === 'function') {
    const idle = globalThis.requestIdleCallback(warm, { timeout: 4000 });
    return () => {
      cancelled = true;
      globalThis.cancelIdleCallback(idle);
    };
  }
  warm();
  return () => {
    cancelled = true;
  };
}
