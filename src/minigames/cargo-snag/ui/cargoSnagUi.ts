import { MINIGAME } from '@/engine/constants';
import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { cargoSnagConfigFor } from '../config';
import { CARGO_SNAG } from '../constants';
import { CARGO_SNAG_SIM } from '../sim';
import type { CargoSnagConfig, CargoSnagInput, CargoSnagSimState } from '../types';
import { CargoSnagHostView } from './CargoSnagHostView';
import { cargoSnagSummaryLines } from './cargoSnagView';
import { useCargoSnagControls, type CargoSnagControls } from './useCargoSnagControls';

const VIEW: MinigameView<CargoSnagConfig, CargoSnagSimState, CargoSnagInput, CargoSnagControls> = {
  sim: CARGO_SNAG_SIM,
  instructions: (config) => ({
    title: 'Cargo Snag',
    startLabel: 'Snag cargo',
    body: [
      `Open bays to find ${String(CARGO_SNAG.MATCH_REQUIRED)} showing the same element and lock that element in. Lock ${String(config.targetTriplets)} ${config.targetTriplets === 1 ? 'element' : 'elements'} before the ${String(config.windowSteps / MINIGAME.STEPS_PER_SECOND)} s scan window closes.`,
      `A Scanner Surge bay adds ${String(config.surgeBonusSteps / MINIGAME.STEPS_PER_SECOND)} s to the window. Opening a bay of a different element breaks the chain you are building.`,
    ],
    controls: 'Tap a bay to open it. Reset chain clears the bays you have open.',
  }),
  summarizeResult: (_result, finalState, config) => cargoSnagSummaryLines(finalState, config),
  configFor: (key, params, course) => cargoSnagConfigFor(key, params, course),
  useControls: useCargoSnagControls,
  View: CargoSnagHostView,
};

/** Cargo Snag on the host: the bay board; start verb and Flip a Quark live in the stage shell. */
export const CARGO_SNAG_UI = createMinigameUi(VIEW, {
  roll: (threshold = CARGO_SNAG.D100_SUCCESS_THRESHOLD) =>
    `Flip a Quark (${threshold}+ locks cargo)`,
});
