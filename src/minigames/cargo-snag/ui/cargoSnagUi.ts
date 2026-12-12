import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { cargoSnagConfigFor } from '../config';
import { CARGO_SNAG } from '../constants';
import { CARGO_SNAG_SIM } from '../sim';
import type { CargoSnagConfig, CargoSnagInput, CargoSnagSimState } from '../types';
import { CargoSnagHostView } from './CargoSnagHostView';
import { useCargoSnagControls, type CargoSnagControls } from './useCargoSnagControls';

const VIEW: MinigameView<CargoSnagConfig, CargoSnagSimState, CargoSnagInput, CargoSnagControls> = {
  sim: CARGO_SNAG_SIM,
  configFor: (key, params, course) => cargoSnagConfigFor(key, params, course),
  useControls: useCargoSnagControls,
  View: CargoSnagHostView,
};

/** Cargo Snag on the host: the tap button, and the d100 skip in the dock. */
export const CARGO_SNAG_UI = createMinigameUi(VIEW, {
  roll: `Roll d100 instead (${CARGO_SNAG.D100_SUCCESS_THRESHOLD}+ wins)`,
});
