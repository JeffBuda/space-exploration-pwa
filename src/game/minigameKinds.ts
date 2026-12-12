/** The kinds of the games this build ships, for validating a save. */
import { MINIGAME_DEFS } from '@/minigames';
import type { LegacyPhaseGames } from '@/lib/saveMigrations';

/** The phases games had before they moved onto MINIGAME, for migrating a save. */
export const LEGACY_PHASES: LegacyPhaseGames = {
  PIRATE_ENCOUNTER: {
    kind: MINIGAME_DEFS.SIGNAL_JAMMER.kind,
    traits: MINIGAME_DEFS.SIGNAL_JAMMER.traits,
  },
  MINING_PROBE_LANDER: {
    kind: MINIGAME_DEFS.MINING_PROBE_LANDER.kind,
    traits: MINIGAME_DEFS.MINING_PROBE_LANDER.traits,
  },
};

export const MINIGAME_KINDS: ReadonlySet<string> = new Set(Object.keys(MINIGAME_DEFS));
