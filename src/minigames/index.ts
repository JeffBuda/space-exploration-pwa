/** The list of games, by kind: the only file that names every game. A new game is one line here (see the new-minigame skill). */
import type { MinigameBinding } from '@/engine/minigames/bind';
import type { MinigameKind } from '@/engine/minigames/minigame.types';
import { LANDER_BINDING } from '@/minigames/mining-probe-lander/def';
import { SIGNAL_JAMMER_BINDING } from '@/minigames/signal-jammer/def';
import { CARGO_SNAG_BINDING } from '@/minigames/cargo-snag/def';

export const MINIGAME_DEFS: Readonly<Record<MinigameKind, MinigameBinding>> = {
  SIGNAL_JAMMER: SIGNAL_JAMMER_BINDING,
  MINING_PROBE_LANDER: LANDER_BINDING,
  CARGO_SNAG: CARGO_SNAG_BINDING,
};
