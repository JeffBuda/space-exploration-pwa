import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { SIGNAL_JAMMER } from '../constants';
import { jammerConfigFor } from '../config';
import { SIGNAL_JAMMER_SIM } from '../sim';
import type { JammerConfig, JammerInput, JammerSimState } from '../types';
import { JammerHostView } from './JammerHostView';
import { useJammerControls, type JammerControls } from './useJammerControls';

const VIEW: MinigameView<JammerConfig, JammerSimState, JammerInput, JammerControls> = {
  sim: SIGNAL_JAMMER_SIM,
  configFor: (key, params) => jammerConfigFor(key, params),
  useControls: useJammerControls,
  View: JammerHostView,
};

/** The Signal Jammer on the host: the sliders and scope, and the d100 skip in the dock. */
export const SIGNAL_JAMMER_UI = createMinigameUi(VIEW, {
  roll: `Roll d100 instead (${SIGNAL_JAMMER.D100_SUCCESS_THRESHOLD}+ evades)`,
});
