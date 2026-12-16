import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { coreIgnitionConfigFor } from '../config';
import { CORE_IGNITION } from '../constants';
import { CORE_IGNITION_SIM } from '../sim';
import type { CoreIgnitionConfig, CoreIgnitionInput, CoreIgnitionSimState } from '../types';
import { CoreIgnitionHostView } from './CoreIgnitionHostView';
import { burnBanked, formatSeconds } from './reactorView';
import { useCoreIgnitionControls, type CoreIgnitionControls } from './useCoreIgnitionControls';

const VIEW: MinigameView<
  CoreIgnitionConfig,
  CoreIgnitionSimState,
  CoreIgnitionInput,
  CoreIgnitionControls
> = {
  sim: CORE_IGNITION_SIM,
  instructions: {
    title: 'Core Ignition',
    startLabel: 'Start Ignition',
    body: [
      'Hold the reactor in its ignition band until it has banked the burn target inside the window. A breach or a quench ends the run early.',
    ],
    controls: 'Tap an actuator to nudge the gauges. The window keeps counting down either way.',
  },
  summarizeResult: (result, finalState, config) => {
    const banked = burnBanked(finalState);
    if (banked === undefined) return [];
    return [
      `Burn banked: ${formatSeconds(banked)} of ${formatSeconds(config.targetBurnSteps)} target.`,
    ];
  },
  configFor: coreIgnitionConfigFor,
  useControls: useCoreIgnitionControls,
  View: CoreIgnitionHostView,
};

/** Core Ignition on the host: the reactor screen; start verb and Flip a Quark live in the stage shell. */
export const CORE_IGNITION_UI = createMinigameUi(VIEW, {
  roll: (threshold = CORE_IGNITION.D100_SUCCESS_THRESHOLD) =>
    `Flip a Quark (${threshold}+ ignites)`,
});
