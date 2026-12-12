import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { bodyVisualSpecFromCourse } from '@/components/celestial/bodyVisualSpecFromCourse';
import { LANDER } from '../constants';
import { landerConfigFor } from '../config';
import { LANDER_SIM } from '../sim';
import { LANDER_BINDING } from '../def';
import type { LanderInput, LanderSimState } from '../types';
import { LanderHostView, type LanderViewConfig } from './LanderHostView';
import { useLanderControls, type LanderControls } from './useLanderControls';

const VIEW: MinigameView<LanderViewConfig, LanderSimState, LanderInput, LanderControls> = {
  sim: LANDER_SIM,
  briefed: true,
  configFor: (key, params, course) => ({
    ...landerConfigFor(key, params, course),
    visualSpec: bodyVisualSpecFromCourse(course, key, LANDER_BINDING.kind),
  }),
  useControls: useLanderControls,
  View: LanderHostView,
};

/** The Mining Probe Lander on the host: a briefing, the flight, and the d100 or an abort in the dock. */
export const LANDER_UI = createMinigameUi(VIEW, {
  roll: `Roll d100 instead (${LANDER.D100_SUCCESS_THRESHOLD}+ lands)`,
  abort: 'Abort Landing',
});
