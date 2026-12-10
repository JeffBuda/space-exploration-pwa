/** Soldiering's binding into the minigame framework. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { bindMinigame } from '@/engine/minigames/bind';
import { SOLDIERING_CIRCUIT_CONFIG } from './config';
import { SOLDIERING_CIRCUIT } from './constants';
import { SOLDIERING_CIRCUIT_PARAMS } from './params';
import { SOLDIERING_CIRCUIT_SIM } from './sim';

/** Until the game answers a trigger, the debug tools start it from the star system hub. */
const soldieringCircuitStartable = (state: GameState): boolean =>
  state.gamePhase === 'STAR_SYSTEM_HUB';

export const SOLDIERING_CIRCUIT_BINDING = bindMinigame({
  kind: 'SOLDIERING_CIRCUIT',
  phase: 'MINIGAME',
  assistThreshold: SOLDIERING_CIRCUIT.D100_SUCCESS_THRESHOLD,
  archetype: 'ACTIVITY',
  simRevision: 1,
  triggers: [],
  traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: false },
  startable: soldieringCircuitStartable,
  sim: SOLDIERING_CIRCUIT_SIM,
  params: SOLDIERING_CIRCUIT_PARAMS,
  configFor: () => SOLDIERING_CIRCUIT_CONFIG,
  /** The oracle swings G2, G3 and G4 onto BUS A, one step apart. */
  solve: () =>
    [
      { step: 0, input: { gate: 'G2' } },
      { step: 1, input: { gate: 'G3' } },
      { step: 2, input: { gate: 'G4' } },
    ] as const,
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
