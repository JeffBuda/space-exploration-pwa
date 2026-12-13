import { Suspense, useState } from 'react';
import { chunkLoader, lazyFromLoader } from '@/lib/lazyChunk';
import { FaultBoundary } from '@/components/ui/FaultBoundary';
import { FaultDock, GameFault } from './GameFault';
import { LoadingGame } from './LoadingGame';
import type { MinigameContainerProps, MinigameDockProps, MinigameUi } from './hostTypes';

const containerOf = (ui: MinigameUi) => ui.Container;
const dockOf = (ui: MinigameUi) => ui.Dock;

/**
 * A game's screen that loads on first use: its code is a separate chunk, fetched when the game
 * first opens (the PWA precache holds it, so it also loads offline). The reducer never needs it.
 * A chunk that fails to load is retried with backoff, then shown with a Retry button — a fresh
 * device whose first fetch raced the service-worker precache is never stuck for the session.
 * A screen that throws after loading shows the same notice; the d100 assist dock stays usable.
 */
export function lazyMinigameUi(load: () => Promise<MinigameUi>): MinigameUi {
  const loader = chunkLoader(load);

  const Container = (props: MinigameContainerProps) => {
    const [attempt, setAttempt] = useState(0);
    const [Game, setGame] = useState(() => lazyFromLoader(loader, containerOf));
    const onRetry = () => {
      loader.reset();
      setAttempt((value) => value + 1);
      setGame(lazyFromLoader(loader, containerOf));
    };
    return (
      <FaultBoundary key={attempt} fallback={<GameFault onRetry={onRetry} />}>
        <Suspense fallback={<LoadingGame />}>
          <Game {...props} />
        </Suspense>
      </FaultBoundary>
    );
  };

  const Dock = (props: MinigameDockProps) => {
    const [GameDock] = useState(() => lazyFromLoader(loader, dockOf));
    return (
      <FaultBoundary fallback={<FaultDock {...props} />}>
        <Suspense fallback={null}>
          <GameDock {...props} />
        </Suspense>
      </FaultBoundary>
    );
  };

  return { Container, Dock, preload: () => loader.preload() };
}
