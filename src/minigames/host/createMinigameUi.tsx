import type { SimState } from '@/engine/minigames/minigame.sim.types';
import { AssistDock } from './AssistDock';
import { MinigameHost } from './MinigameHost';
import type {
  MinigameContainerProps,
  MinigameDockProps,
  MinigameDockText,
  MinigameInstructionsInput,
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
  const useInstructionsFor = (input: MinigameInstructionsInput) => {
    const config = view.configFor(input.runKey, input.setup?.params ?? {}, input.setup?.course);
    const ctx = {
      bodyName: input.bodyName,
      safety: input.safety,
      stakes: input.stakes,
      freighter: input.freighter,
    };
    return typeof view.instructions === 'function'
      ? view.instructions(config, ctx)
      : view.instructions;
  };
  const summarizeHeld: MinigameUi['summarizeHeld'] = (held, stakes = '') => {
    const config = view.configFor(
      held.outcome.key ?? '',
      held.outcome.setup?.params ?? {},
      held.outcome.setup?.course
    );
    return view.summarizeResult(held.result, held.outcome.finalState, config, stakes).slice(0, 3);
  };
  return { Container, Dock, rollText: dockText.roll, useInstructionsFor, summarizeHeld };
}
