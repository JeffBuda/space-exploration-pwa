import { Suspense, lazy, use } from 'react';
import { FaultBoundary } from './FaultBoundary';
import { FaultDock, GameFault } from './GameFault';
import { LoadingGame } from './LoadingGame';
import type {
  MinigameContainerProps,
  MinigameDockProps,
  MinigameInstructionsInput,
  MinigameUi,
} from './hostTypes';

/**
 * A game's screen that loads on first use: its code is a separate chunk, fetched when the game
 * first opens (the PWA precache holds it, so it also loads offline). The reducer never needs it.
 * A chunk that fails to load, or a screen that throws, shows a notice and leaves the assist usable.
 * Resolving instructions suspends until the chunk arrives, so the stage shell shows LoadingGame.
 */
export function lazyMinigameUi(load: () => Promise<MinigameUi>): MinigameUi {
  let cached: MinigameUi | undefined;
  let promise: Promise<MinigameUi> | undefined;
  const ensure = (): Promise<MinigameUi> => {
    promise ??= load().then((ui) => {
      cached = ui;
      return ui;
    });
    return promise;
  };
  const LazyContainer = lazy(async () => ({ default: (await ensure()).Container }));
  const LazyDock = lazy(async () => ({ default: (await ensure()).Dock }));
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
  function useInstructionsFor(input: MinigameInstructionsInput) {
    return use(ensure()).useInstructionsFor(input);
  }
  return {
    Container,
    Dock,
    get rollText() {
      return cached?.rollText ?? '';
    },
    useInstructionsFor,
    summarizeHeld: (held, stakes) => cached?.summarizeHeld(held, stakes) ?? [],
  };
}
