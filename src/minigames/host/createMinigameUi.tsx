import type { SimState } from '@/engine/minigames/minigame.sim.types';
import { AssistDock } from './AssistDock';
import { MinigameHost } from './MinigameHost';
import type {
  MinigameContainerProps,
  MinigameDockProps,
  MinigameDockText,
  MinigameUi,
  MinigameView,
} from './hostTypes';

/** Turns a game's view and dock text into what the shell mounts; the game's types stop here. */
export function createMinigameUi<C, S extends SimState, I, K>(
  view: MinigameView<C, S, I, K>,
  dockText: MinigameDockText
): MinigameUi {
  const Container = (props: MinigameContainerProps) => <MinigameHost view={view} {...props} />;
  const Dock = (props: MinigameDockProps) => <AssistDock text={dockText} {...props} />;
  return { Container, Dock };
}
