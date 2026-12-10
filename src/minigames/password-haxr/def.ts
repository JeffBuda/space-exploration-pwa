/** Password Haxr's binding into the minigame framework. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { bindMinigame } from '@/engine/minigames/bind';
import { haxrConfigFor } from './config';
import { PASSWORD_HAXR } from './constants';
import { haxrOracle } from './oracle';
import { PASSWORD_HAXR_PARAMS } from './params';
import { PASSWORD_HAXR_SIM } from './sim';

/** Until the game answers a trigger, the debug tools start it from the star system hub. */
const haxrStartable = (state: GameState): boolean => state.gamePhase === 'STAR_SYSTEM_HUB';

export const PASSWORD_HAXR_BINDING = bindMinigame({
  kind: 'PASSWORD_HAXR',
  phase: 'MINIGAME',
  assistThreshold: PASSWORD_HAXR.D100_SUCCESS_THRESHOLD,
  archetype: 'GATE',
  simRevision: 1,
  triggers: [],
  traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: false },
  startable: haxrStartable,
  sim: PASSWORD_HAXR_SIM,
  params: PASSWORD_HAXR_PARAMS,
  configFor: haxrConfigFor,
  solve: haxrOracle,
  outcomes: {
    win: [{ kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' }],
    lose: [{ kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' }],
  },
  presentation: {
    title: 'Password Haxr',
    log: {
      category: 'exploration',
      entered: 'Password Haxr began: a six-letter cipher is counting down',
      won: 'Password Haxr breached the cipher',
      lost: 'Password Haxr failed: the cipher expired',
      assistWon: 'the terminal let you in',
      assistLost: 'the terminal locked you out',
    },
  },
});
