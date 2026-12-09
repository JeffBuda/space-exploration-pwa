import { Suspense, lazy } from 'react';
import { LoadingGame } from './LoadingGame';
import type { MinigameContainerProps, MinigameDockProps, MinigameUi } from './hostTypes';

/**
 * A game's screen that loads on first use: its code is a separate chunk, fetched when the game
 * first opens (the PWA precache holds it, so it also loads offline). The reducer never needs it.
 */
export function lazyMinigameUi(load: () => Promise<MinigameUi>): MinigameUi {
  const LazyContainer = lazy(async () => ({ default: (await load()).Container }));
  const LazyDock = lazy(async () => ({ default: (await load()).Dock }));
  const Container = (props: MinigameContainerProps) => (
    <Suspense fallback={<LoadingGame />}>
      <LazyContainer {...props} />
    </Suspense>
  );
  const Dock = (props: MinigameDockProps) => (
    <Suspense fallback={null}>
      <LazyDock {...props} />
    </Suspense>
  );
  return { Container, Dock };
}
