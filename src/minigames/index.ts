/** The list of games, by kind: the only file that names every game. Its generated blocks come from src/minigames/ (see the new-minigame skill). */
import type { MinigameBinding } from '@/engine/minigames/bind';
import type { MinigameKind } from '@/engine/minigames/minigame.types';
// BEGIN GENERATED: MINIGAME_IMPORTS
import { CARGO_SNAG_BINDING } from '@/minigames/cargo-snag/def';
import { CORE_IGNITION_BINDING } from '@/minigames/core-ignition/def';
import { LANDER_BINDING } from '@/minigames/mining-probe-lander/def';
import { PASSWORD_HAXR_BINDING } from '@/minigames/password-haxr/def';
import { SIGNAL_JAMMER_BINDING } from '@/minigames/signal-jammer/def';
import { SOLDIERING_CIRCUIT_BINDING } from '@/minigames/soldiering-circuit/def';
// END GENERATED: MINIGAME_IMPORTS

export const MINIGAME_DEFS: Readonly<Record<MinigameKind, MinigameBinding>> = {
  // BEGIN GENERATED: MINIGAME_DEFS
  CARGO_SNAG: CARGO_SNAG_BINDING,
  CORE_IGNITION: CORE_IGNITION_BINDING,
  MINING_PROBE_LANDER: LANDER_BINDING,
  PASSWORD_HAXR: PASSWORD_HAXR_BINDING,
  SIGNAL_JAMMER: SIGNAL_JAMMER_BINDING,
  SOLDIERING_CIRCUIT: SOLDIERING_CIRCUIT_BINDING,
  // END GENERATED: MINIGAME_DEFS
};
