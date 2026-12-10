/** Cargo Snag's binding into the minigame framework. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { bindMinigame } from '@/engine/minigames/bind';
import { cargoSnagConfigFor } from './config';
import { CARGO_SNAG } from './constants';
import { CARGO_SNAG_PARAMS } from './params';
import { CARGO_SNAG_SIM } from './sim';
import { solveCargoSnag } from './solve';

/** Until the game answers a trigger, the debug tools start it from the star system hub. */
const cargoSnagStartable = (state: GameState): boolean => state.gamePhase === 'STAR_SYSTEM_HUB';

export const CARGO_SNAG_BINDING = bindMinigame({
  kind: 'CARGO_SNAG',
  phase: 'MINIGAME',
  assistThreshold: CARGO_SNAG.D100_SUCCESS_THRESHOLD,
  archetype: 'ACTIVITY',
  simRevision: 1,
  triggers: [],
  traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: false },
  startable: cargoSnagStartable,
  sim: CARGO_SNAG_SIM,
  params: CARGO_SNAG_PARAMS,
  configFor: cargoSnagConfigFor,
  solve: solveCargoSnag,
  outcomes: {
    win: [
      { kind: 'CREDITS', delta: CARGO_SNAG.WIN_CREDITS },
      { kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' },
    ],
    lose: [{ kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' }],
  },
  presentation: {
    title: 'Cargo Snag',
    log: {
      category: 'exploration',
      entered: 'Cargo Snag began',
      won: 'Cargo Snag locked the cargo',
      lost: 'Cargo Snag ran out of time',
      assistWon: 'it went your way',
      assistLost: 'it did not go your way',
    },
  },
});
