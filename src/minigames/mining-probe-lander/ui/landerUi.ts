import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { bodyVisualSpecFromCourse } from '@/components/celestial/bodyVisualSpecFromCourse';
import { LANDER } from '../constants';
import { landerConfigFor } from '../config';
import { LANDER_SIM } from '../sim';
import type { LanderInput, LanderSimState } from '../types';
import { LanderHostView, type LanderViewConfig } from './LanderHostView';
import { landerSummaryLines, toMetersPerSecond } from './landerView';
import { useLanderControls, type LanderControls } from './useLanderControls';

const VIEW: MinigameView<LanderViewConfig, LanderSimState, LanderInput, LanderControls> = {
  sim: LANDER_SIM,
  instructions: (config, ctx) => ({
    title: `Land on ${ctx.bodyName}`,
    startLabel: 'Start Landing',
    stakes: `If the probe is lost, you return to orbit and lose ${String(LANDER.FAILURE_ENERGY_COST[ctx.safety])} energy.`,
    body: [
      `Steer onto a flat green pad and keep touchdown at or under ${toMetersPerSecond(config.safeMaxVy).toFixed(0)} m/s down and ${toMetersPerSecond(config.safeMaxVx).toFixed(0)} m/s drift.`,
    ],
    controls: 'Keyboard: W / ↑ main thrust · A/D or ←/→ lateral. Touch: hold the thruster pads.',
  }),
  summarizeResult: (result, finalState) => landerSummaryLines(result, finalState),
  configFor: (key, params, course) => ({
    ...landerConfigFor(key, params, course),
    visualSpec: bodyVisualSpecFromCourse(course, key),
  }),
  useControls: useLanderControls,
  View: LanderHostView,
};

/** The Mining Probe Lander on the host: the flight; start verb and Flip a Quark live in the stage shell. */
export const LANDER_UI = createMinigameUi(VIEW, {
  roll: (threshold = LANDER.D100_SUCCESS_THRESHOLD) => `Flip a Quark (${threshold}+ lands)`,
});
