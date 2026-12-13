import { Suspense, use, useState } from 'react';
import { chunkLoader, lazyFromLoader } from '@/lib/lazyChunk';
import { FaultBoundary } from '@/components/ui/FaultBoundary';
import { FaultDock, GameFault } from './GameFault';
import { LoadingGame } from './LoadingGame';
import type {
  MinigameContainerProps,
  MinigameDockProps,
  MinigameInstructionsInput,
  MinigameUi,
} from './hostTypes';

const containerOf = (ui: MinigameUi) => ui.Container;
const dockOf = (ui: MinigameUi) => ui.Dock;
const noopResolve = (): void => undefined;
const emptyRollText = (): string => '';

/**
 * A game's screen that loads on first use: its code is a separate chunk, fetched when the game
 * first opens (the PWA precache holds it, so it also loads offline). The reducer never needs it.
 * A chunk that fails to load is retried with backoff, then shown with a Retry button — a fresh
 * device whose first fetch raced the service-worker precache is never stuck for the session.
 * A screen that throws after loading shows the same notice; the d100 assist dock stays usable.
 * Resolving instructions suspends until the chunk arrives, so the stage shell shows LoadingGame.
 */
export function lazyMinigameUi(load: () => Promise<MinigameUi>): MinigameUi {
  const loader = chunkLoader(load);
  let cached: MinigameUi | undefined;
  let promise: Promise<MinigameUi> | undefined;
  const ensure = (): Promise<MinigameUi> => {
    promise ??= loader
      .load()
      .then((ui) => {
        cached = ui;
        return ui;
      })
      .catch((error: unknown) => {
        promise = undefined;
        throw error;
      });
    return promise;
  };
  // One lazy component per game, created here: once the chunk resolves it renders
  // synchronously on every later mount. Only a Retry (after a failed load) swaps in
  // a fresh lazy component, since React.lazy caches a rejected load for its lifetime.
  const initialContainer = lazyFromLoader(loader, containerOf);
  const Container = (props: MinigameContainerProps) => {
    const [attempt, setAttempt] = useState(0);
    const [Game, setGame] = useState(() => initialContainer);
    const onRetry = () => {
      loader.reset();
      promise = undefined;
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
  const initialDock = lazyFromLoader(loader, dockOf);
  const Dock = (props: MinigameDockProps) => {
    const [GameDock] = useState(() => initialDock);
    return (
      <FaultBoundary fallback={<FaultDock {...props} />}>
        <Suspense fallback={null}>
          <GameDock {...props} />
        </Suspense>
      </FaultBoundary>
    );
  };
  function useInstructionsFor(input: MinigameInstructionsInput) {
    return use(ensure()).useInstructionsFor(input);
  }
  return {
    Container,
    Dock,
    get rollText() {
      return cached?.rollText ?? emptyRollText;
    },
    useInstructionsFor,
    summarizeHeld: (held, stakes) => cached?.summarizeHeld(held, stakes) ?? [],
    preload: () => ensure().then(noopResolve, noopResolve),
  };
}
