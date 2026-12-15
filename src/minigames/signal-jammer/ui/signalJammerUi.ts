import { MINIGAME } from '@/engine/constants';
import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { SIGNAL_JAMMER } from '../constants';
import { jammerConfigFor } from '../config';
import { SIGNAL_JAMMER_SIM } from '../sim';
import type { JammerConfig, JammerInput, JammerSimState } from '../types';
import { JammerHostView } from './JammerHostView';
import { jammerSummaryLines } from './jammerView';
import { useJammerControls, type JammerControls } from './useJammerControls';

const VIEW: MinigameView<JammerConfig, JammerSimState, JammerInput, JammerControls> = {
  sim: SIGNAL_JAMMER_SIM,
  instructions: (config, ctx) => ({
    title: 'Pirate Interception!',
    startLabel: 'Start Jamming',
    ...(ctx.stakes !== '' ? { stakes: ctx.stakes } : {}),
    body: [
      `Pirates have grabbed you mid-hop. Match the red carrier's frequency and amplitude within ±${String(config.tolerancePercent)}% inside ${String(config.windowSteps / MINIGAME.STEPS_PER_SECOND)} seconds to jam them and break away.`,
    ],
    controls: 'Move each slider until both axes lock. The countdown runs either way.',
  }),
  summarizeResult: (result, finalState, config, stakes) =>
    jammerSummaryLines(result, finalState, config, stakes),
  configFor: (key, params) => jammerConfigFor(key, params),
  useControls: useJammerControls,
  View: JammerHostView,
};

/** The Signal Jammer on the host: the scope and sliders; start verb and Flip a Quark live in the stage shell. */
export const SIGNAL_JAMMER_UI = createMinigameUi(VIEW, {
  roll: (threshold = SIGNAL_JAMMER.D100_SUCCESS_THRESHOLD) => `Flip a Quark (${threshold}+ evades)`,
});
