import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { haxrConfigFor } from '../config';
import { PASSWORD_HAXR } from '../constants';
import { PASSWORD_HAXR_SIM } from '../sim';
import type { HaxrConfig, HaxrInput, HaxrSimState } from '../types';
import { HaxrHostView } from './HaxrHostView';
import { slotsCracked } from './haxrView';
import { usePasswordHaxrControls, type HaxrControls } from './usePasswordHaxrControls';

const VIEW: MinigameView<HaxrConfig, HaxrSimState, HaxrInput, HaxrControls> = {
  sim: PASSWORD_HAXR_SIM,
  instructions: (config, ctx) => ({
    title: 'Password Haxr',
    startLabel: 'Start Breach',
    stakes:
      ctx.freighter === undefined
        ? 'Fail, and you stay docked.'
        : 'Fail, and the transponder stays locked. The breach fee is spent either way.',
    body: [
      ctx.freighter === undefined
        ? "You forgot your ship's power-up password, so the launch hatch is locked. Hack your own password to get going."
        : `${ctx.freighter}'s transponder is locked. Crack its password to take over the freighter.`,
      `Crack the ${String(config.code.length)}-letter cipher one slot at a time, left to right, in ${String(config.timeLimitSeconds)} s. A hit locks the slot. A miss rules that letter out for the slot.`,
    ],
    controls: 'Keyboard: type A to Z. Touch: tap a key.',
  }),
  summarizeResult: (_result, finalState, config) => {
    const cracked = slotsCracked(finalState);
    if (cracked === undefined) return [];
    return [`Slots cracked: ${String(cracked)} of ${String(config.code.length)}.`];
  },
  configFor: (key, params) => haxrConfigFor(key, params),
  useControls: usePasswordHaxrControls,
  View: HaxrHostView,
};

/** Password Haxr on the host: the keypad; start verb and Flip a Quark live in the stage shell. */
export const PASSWORD_HAXR_UI = createMinigameUi(VIEW, {
  roll: (threshold = PASSWORD_HAXR.D100_SUCCESS_THRESHOLD) =>
    `Flip a Quark (${threshold}+ breaches)`,
});
