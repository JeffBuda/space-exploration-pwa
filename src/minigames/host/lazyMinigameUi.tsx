import { Suspense, lazy } from 'react';
import { FaultBoundary } from './FaultBoundary';
import { FaultDock, GameFault } from './GameFault';
import { LoadingGame } from './LoadingGame';
import type { MinigameContainerProps, MinigameDockProps, MinigameUi } from './hostTypes';

/**
 * A game's screen that loads on first use: its code is a separate chunk, fetched when the game
 * first opens (the PWA precache holds it, so it also loads offline). The reducer never needs it.
 * A chunk that fails to load, or a screen that throws, shows a notice and leaves the assist usable.
 */
export function lazyMinigameUi(load: () => Promise<MinigameUi>): MinigameUi {
  const LazyContainer = lazy(async () => ({ default: (await load()).Container }));
  const LazyDock = lazy(async () => ({ default: (await load()).Dock }));
  const Container = (props: MinigameContainerProps) => (
    <FaultBoundary fallback={<GameFault />}>
      <Suspense fallback={<LoadingGame />}>
        <LazyContainer {...props} />
      </Suspense>
    </FaultBoundary>
  );
  const Dock = (props: MinigameDockProps) => (
    <FaultBoundary fallback={<FaultDock {...props} />}>
      <Suspense fallback={null}>
        <LazyDock {...props} />
      </Suspense>
    </FaultBoundary>
  );
  return { Container, Dock };
}
