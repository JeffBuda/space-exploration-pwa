/** Soldiering's binding into the minigame framework. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { bindMinigame } from '@/engine/minigames/bind';
import { soldieringCircuitConfigFor } from './config';
import { SOLDIERING_CIRCUIT } from './constants';
import { SOLDIERING_CIRCUIT_PARAMS } from './params';
import { planRoute } from './plan';
import { SOLDIERING_CIRCUIT_SIM } from './sim';

/** Until the game answers a trigger, the debug tools start it from the star system hub. */
const soldieringCircuitStartable = (state: GameState): boolean =>
  state.gamePhase === 'STAR_SYSTEM_HUB';

export const SOLDIERING_CIRCUIT_BINDING = bindMinigame({
  kind: 'SOLDIERING_CIRCUIT',
  phase: 'MINIGAME',
  assistThreshold: SOLDIERING_CIRCUIT.D100_SUCCESS_THRESHOLD,
  archetype: 'ACTIVITY',
  simRevision: 2,
  triggers: [],
  traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: false },
  startable: soldieringCircuitStartable,
  sim: SOLDIERING_CIRCUIT_SIM,
  params: SOLDIERING_CIRCUIT_PARAMS,
  configFor: soldieringCircuitConfigFor,
  /** The oracle: the shortest swings that lock this attempt's circuit. */
  solve: planRoute,
  outcomes: {
    win: [{ kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' }],
    lose: [{ kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' }],
  },
  presentation: {
    title: 'Soldiering',
    log: {
      category: 'exploration',
      entered: 'Soldiering began',
      won: 'Soldiering locked the circuit',
      lost: 'Soldiering failed to lock the circuit',
      assistWon: 'it went your way',
      assistLost: 'it did not go your way',
    },
  },
});
