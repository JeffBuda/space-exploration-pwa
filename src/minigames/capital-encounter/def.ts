/** Capital Encounter's binding into the minigame framework. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { bindMinigame } from '@/engine/minigames/bind';
import { capitalEncounterConfigFor } from './config';
import { CAPITAL_ENCOUNTER } from './constants';
import { solveCapitalEncounter } from './oracle';
import { CAPITAL_ENCOUNTER_PARAMS } from './params';
import { capitalEncounterLose, capitalEncounterWin } from './settle';
import { CAPITAL_ENCOUNTER_SIM } from './sim';

/** Until a trigger answers it, the debug tools start a fight from the star system hub. */
const capitalEncounterStartable = (state: GameState): boolean =>
  state.gamePhase === 'STAR_SYSTEM_HUB';

export const CAPITAL_ENCOUNTER_BINDING = bindMinigame({
  kind: 'CAPITAL_ENCOUNTER',
  phase: 'MINIGAME',
  assistThreshold: CAPITAL_ENCOUNTER.D100_SUCCESS_THRESHOLD,
  archetype: 'ACTIVITY',
  simRevision: 1,
  triggers: [],
  traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: false },
  startable: capitalEncounterStartable,
  sim: CAPITAL_ENCOUNTER_SIM,
  params: CAPITAL_ENCOUNTER_PARAMS,
  configFor: capitalEncounterConfigFor,
  solve: solveCapitalEncounter,
  onWin: capitalEncounterWin,
  onLose: capitalEncounterLose,
  presentation: {
    title: 'Capital Encounter',
    log: {
      category: 'exploration',
      entered: 'A capital ship has you in its sights',
      won: 'The capital ship is finished; the wreck is yours',
      lost: 'The capital ship drove you off',
      assistWon: 'the gods of the Quark smiled and the enemy broke off',
      assistLost: 'the Quark flip failed and you fled with half your hold',
    },
  },
});
