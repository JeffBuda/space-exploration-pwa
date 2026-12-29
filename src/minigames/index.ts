/** The list of games, by kind: the only file that names every game. Its generated blocks come from src/minigames/ (see the new-minigame skill). Each game's golden hash lives in its slice. */
import type { MinigameBinding } from '@/engine/minigames/bind';
import type { MinigameKind } from '@/engine/minigames/minigame.types';
// BEGIN GENERATED: MINIGAME_IMPORTS
import { CAPITAL_ENCOUNTER_BINDING } from '@/minigames/capital-encounter/def';
import { CAPITAL_ENCOUNTER_GOLDEN_HASH } from '@/minigames/capital-encounter/golden';
import { CARGO_SNAG_BINDING } from '@/minigames/cargo-snag/def';
import { CARGO_SNAG_GOLDEN_HASH } from '@/minigames/cargo-snag/golden';
import { CORE_IGNITION_BINDING } from '@/minigames/core-ignition/def';
import { CORE_IGNITION_GOLDEN_HASH } from '@/minigames/core-ignition/golden';
import { LANDER_BINDING } from '@/minigames/mining-probe-lander/def';
import { MINING_PROBE_LANDER_GOLDEN_HASH } from '@/minigames/mining-probe-lander/golden';
import { ORBITAL_PLANET_SCANR_BINDING } from '@/minigames/orbital-planet-scanr/def';
import { ORBITAL_PLANET_SCANR_GOLDEN_HASH } from '@/minigames/orbital-planet-scanr/golden';
import { PASSWORD_HAXR_BINDING } from '@/minigames/password-haxr/def';
import { PASSWORD_HAXR_GOLDEN_HASH } from '@/minigames/password-haxr/golden';
import { SIGNAL_JAMMER_BINDING } from '@/minigames/signal-jammer/def';
import { SIGNAL_JAMMER_GOLDEN_HASH } from '@/minigames/signal-jammer/golden';
import { SOLDIERING_CIRCUIT_BINDING } from '@/minigames/soldiering-circuit/def';
import { SOLDIERING_CIRCUIT_GOLDEN_HASH } from '@/minigames/soldiering-circuit/golden';
// END GENERATED: MINIGAME_IMPORTS

export const MINIGAME_DEFS: Readonly<Record<MinigameKind, MinigameBinding>> = {
  // BEGIN GENERATED: MINIGAME_DEFS
  CAPITAL_ENCOUNTER: CAPITAL_ENCOUNTER_BINDING,
  CARGO_SNAG: CARGO_SNAG_BINDING,
  CORE_IGNITION: CORE_IGNITION_BINDING,
  MINING_PROBE_LANDER: LANDER_BINDING,
  ORBITAL_PLANET_SCANR: ORBITAL_PLANET_SCANR_BINDING,
  PASSWORD_HAXR: PASSWORD_HAXR_BINDING,
  SIGNAL_JAMMER: SIGNAL_JAMMER_BINDING,
  SOLDIERING_CIRCUIT: SOLDIERING_CIRCUIT_BINDING,
  // END GENERATED: MINIGAME_DEFS
};

export const MINIGAME_GOLDEN_HASHES: Readonly<Record<MinigameKind, string>> = {
  // BEGIN GENERATED: MINIGAME_GOLDENS
  CAPITAL_ENCOUNTER: CAPITAL_ENCOUNTER_GOLDEN_HASH,
  CARGO_SNAG: CARGO_SNAG_GOLDEN_HASH,
  CORE_IGNITION: CORE_IGNITION_GOLDEN_HASH,
  MINING_PROBE_LANDER: MINING_PROBE_LANDER_GOLDEN_HASH,
  ORBITAL_PLANET_SCANR: ORBITAL_PLANET_SCANR_GOLDEN_HASH,
  PASSWORD_HAXR: PASSWORD_HAXR_GOLDEN_HASH,
  SIGNAL_JAMMER: SIGNAL_JAMMER_GOLDEN_HASH,
  SOLDIERING_CIRCUIT: SOLDIERING_CIRCUIT_GOLDEN_HASH,
  // END GENERATED: MINIGAME_GOLDENS
};
