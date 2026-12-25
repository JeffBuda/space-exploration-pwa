/** Password Haxr's binding into the minigame framework. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { bindMinigame } from '@/engine/minigames/bind';
import { haxrConfigFor } from './config';
import { PASSWORD_HAXR } from './constants';
import { haxrOracle } from './oracle';
import { PASSWORD_HAXR_PARAMS } from './params';
import { PASSWORD_HAXR_SIM } from './sim';

/** The debug tools may also start a practice run from the star system hub. */
const haxrStartable = (state: GameState): boolean => state.gamePhase === 'STAR_SYSTEM_HUB';

export const PASSWORD_HAXR_BINDING = bindMinigame({
  kind: 'PASSWORD_HAXR',
  phase: 'MINIGAME',
  assistThreshold: PASSWORD_HAXR.D100_SUCCESS_THRESHOLD,
  archetype: 'GATE',
  simRevision: 1,
  triggers: ['SPACEPORT_UNDOCK', 'FREIGHTER_BREACH'],
  traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: false },
  startable: haxrStartable,
  sim: PASSWORD_HAXR_SIM,
  params: PASSWORD_HAXR_PARAMS,
  configFor: haxrConfigFor,
  solve: haxrOracle,
  outcomes: {
    // The gate on leaving: a win (or a winning d100 roll) completes the undock to the
    // system hub; a loss puts the ship back in the spaceport, undock refused.
    win: [{ kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' }],
    lose: [{ kind: 'RETURN_TO', phase: 'SPACEPORT_WELCOME' }],
  },
  presentation: {
    title: 'Password Haxr',
    log: {
      category: 'exploration',
      entered:
        'You forgot your ship power-up password, so the hatch stays locked: Password Haxr began, a six-letter cipher counting down',
      won: 'Password Haxr breached your own password: the hatch opens and you undock',
      lost: 'Password Haxr failed: the cipher expired and you stay docked',
      assistWon: 'the terminal accepted the roll and let you undock',
      assistLost: 'the terminal rejected the roll: you stay docked',
      breach: {
        entered:
          "A freighter's transponder is locked: Password Haxr began, a six-letter cipher counting down",
        won: 'Password Haxr cracked the transponder: the freighter is hacked',
        lost: 'Password Haxr failed: the cipher expired and the transponder held',
        assistWon: 'the terminal accepted the roll and the freighter is hacked',
        assistLost: 'the terminal rejected the roll: the transponder held',
      },
    },
  },
});
