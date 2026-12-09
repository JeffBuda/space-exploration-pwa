import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { LANDER } from '../constants';
import { landerConfigFor } from '../config';
import { LANDER_SIM } from '../sim';
import type { LanderConfig, LanderInput, LanderSimState } from '../types';
import { LanderHostView } from './LanderHostView';
import { useLanderControls, type LanderControls } from './useLanderControls';

const VIEW: MinigameView<LanderConfig, LanderSimState, LanderInput, LanderControls> = {
  sim: LANDER_SIM,
  briefed: true,
  configFor: landerConfigFor,
  useControls: useLanderControls,
  View: LanderHostView,
};

/** The Mining Probe Lander on the host: a briefing, the flight, and the d100 or an abort in the dock. */
export const LANDER_UI = createMinigameUi(VIEW, {
  roll: `Roll d100 instead (${LANDER.D100_SUCCESS_THRESHOLD}+ lands)`,
  abort: 'Abort Landing',
});
