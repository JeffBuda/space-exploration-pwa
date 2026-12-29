import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { capitalEncounterConfigFor } from '../config';
import { CAPITAL_ENCOUNTER } from '../constants';
import { CAPITAL_ENCOUNTER_SIM } from '../sim';
import type { CapitalEncounterConfig, CapitalEncounterSimState, Orders } from '../types';
import { CapitalEncounterHostView } from './CapitalEncounterHostView';
import { introLines, stakesLine, summaryLines } from './encounterView';
import {
  useCapitalEncounterControls,
  type CapitalEncounterControls,
} from './useCapitalEncounterControls';

const VIEW: MinigameView<
  CapitalEncounterConfig,
  CapitalEncounterSimState,
  Orders,
  CapitalEncounterControls
> = {
  sim: CAPITAL_ENCOUNTER_SIM,
  instructions: (config) => ({
    title: 'Capital Encounter',
    stakes: stakesLine(config),
    body: introLines(config),
    controls:
      'Tap - and + on each dial, tap the enemy hull or a system to aim, then FIRE. Flee charges the jump drive.',
  }),
  summarizeResult: (result, finalState, config) => summaryLines(result, finalState, config),
  configFor: (key, params) => capitalEncounterConfigFor(key, params),
  useControls: useCapitalEncounterControls,
  View: CapitalEncounterHostView,
};

/** Capital Encounter on the host: the turn-by-turn duel; start verb and Flip a Quark live in the stage shell. */
export const CAPITAL_ENCOUNTER_UI = createMinigameUi(VIEW, {
  roll: (threshold = CAPITAL_ENCOUNTER.D100_SUCCESS_THRESHOLD) =>
    `Flip a Quark (${String(threshold)}+ wins)`,
});
