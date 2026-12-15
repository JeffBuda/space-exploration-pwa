import { chunkLoader } from '@/lib/lazyChunk';
import type { DebugTab } from './DebugTab';
import type { GameTab } from './GameTab';

type DebugTabComponent = typeof DebugTab;
type GameTabComponent = typeof GameTab;

export const debugPanelLoader = chunkLoader<DebugTabComponent>(async () => {
  const { DebugTab: Panel } = await import('./DebugTab');
  return Panel;
});

export const gamePanelLoader = chunkLoader<GameTabComponent>(async () => {
  const { GameTab: Panel } = await import('./GameTab');
  return Panel;
});

/** Warms both Game-tab panel chunks in the background; a failed warm-up stays retryable on open. */
export function preloadGamePanels(): Promise<void> {
  return Promise.all([debugPanelLoader.preload(), gamePanelLoader.preload()]).then(() => undefined);
}
