/** Every minigame, by kind. A new minigame is one binding added here. */
import type { MinigameBinding } from './bind';
import type { MinigameKind } from './minigame.types';
import { LANDER_BINDING } from './lander.binding';
import { SIGNAL_JAMMER_BINDING } from './signalJammer.binding';

export const MINIGAMES: Readonly<Record<MinigameKind, MinigameBinding>> = {
  SIGNAL_JAMMER: SIGNAL_JAMMER_BINDING,
  MINING_PROBE_LANDER: LANDER_BINDING,
};
