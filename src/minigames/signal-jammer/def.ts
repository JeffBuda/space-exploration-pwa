/** Signal Jammer's binding into the minigame framework. */
import { SIGNAL_JAMMER } from './constants';
import type { GameState } from '@/engine/gameStateMachine.types';
import { SIGNAL_JAMMER_PARAMS } from './params';
import { jammerConfigFor } from './config';
import { bindMinigame } from '@/engine/minigames/bind';
import { SIGNAL_JAMMER_SIM } from './sim';

/** The pirates can only ambush a ship that is flying a hop. */
const jammerStartable = (state: GameState): boolean =>
  state.gamePhase === 'IN_TRANSIT' && state.activeHop !== null;

export const SIGNAL_JAMMER_BINDING = bindMinigame({
  kind: 'SIGNAL_JAMMER',
  phase: 'MINIGAME',
  assistThreshold: SIGNAL_JAMMER.D100_SUCCESS_THRESHOLD,
  archetype: 'INTERRUPT',
  simRevision: 2,
  triggers: ['LANE_AMBUSH'],
  traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: true },
  startable: jammerStartable,
  sim: SIGNAL_JAMMER_SIM,
  params: SIGNAL_JAMMER_PARAMS,
  configFor: jammerConfigFor,
  solve: (config) => [{ step: 0, input: config.wave }],
  outcomes: {
    win: [
      { kind: 'RETURN_TO', phase: 'IN_TRANSIT' },
      { kind: 'MILESTONE', counter: 'piratesEvadedCount' },
    ],
    lose: [{ kind: 'RETURN_TO', phase: 'PIRATE_LOSS' }],
  },
  presentation: {
    title: 'Pirate Ambush',
    log: {
      category: 'pirates',
      entered: 'Pirates intercepted you on the way to {dest}',
      resumed: 'Evaded the pirates, resuming the hop to {dest}',
      won: 'Jammed the pirate signal',
      lost: 'The jammer failed; pirates closed in',
      assistWon: 'the pirates let you go',
      assistLost: 'the pirates breached the hold',
    },
  },
});
