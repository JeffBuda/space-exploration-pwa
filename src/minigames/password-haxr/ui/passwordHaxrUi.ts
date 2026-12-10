import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { haxrConfigFor } from '../config';
import { PASSWORD_HAXR } from '../constants';
import { PASSWORD_HAXR_SIM } from '../sim';
import type { HaxrConfig, HaxrInput, HaxrSimState } from '../types';
import { HaxrHostView } from './HaxrHostView';
import { usePasswordHaxrControls, type HaxrControls } from './usePasswordHaxrControls';

const VIEW: MinigameView<HaxrConfig, HaxrSimState, HaxrInput, HaxrControls> = {
  sim: PASSWORD_HAXR_SIM,
  briefed: true,
  configFor: (key, params) => haxrConfigFor(key, params),
  useControls: usePasswordHaxrControls,
  View: HaxrHostView,
};

/** Password Haxr on the host: a briefing, the keypad, and the d100 skip in the dock. */
export const PASSWORD_HAXR_UI = createMinigameUi(VIEW, {
  roll: `Roll d100 instead (${PASSWORD_HAXR.D100_SUCCESS_THRESHOLD}+ breaches)`,
});
