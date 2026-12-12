import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { coreIgnitionConfigFor } from '../config';
import { CORE_IGNITION } from '../constants';
import { CORE_IGNITION_SIM } from '../sim';
import type { CoreIgnitionConfig, CoreIgnitionInput, CoreIgnitionSimState } from '../types';
import { CoreIgnitionHostView } from './CoreIgnitionHostView';
import { useCoreIgnitionControls, type CoreIgnitionControls } from './useCoreIgnitionControls';

const VIEW: MinigameView<
  CoreIgnitionConfig,
  CoreIgnitionSimState,
  CoreIgnitionInput,
  CoreIgnitionControls
> = {
  sim: CORE_IGNITION_SIM,
  briefed: true,
  configFor: coreIgnitionConfigFor,
  useControls: useCoreIgnitionControls,
  View: CoreIgnitionHostView,
};

/** Core Ignition on the host: the reactor screen and the d100 skip in the dock. */
export const CORE_IGNITION_UI = createMinigameUi(VIEW, {
  roll: `Roll d100 instead (${CORE_IGNITION.D100_SUCCESS_THRESHOLD}+ wins)`,
});
