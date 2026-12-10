/** Core Ignition's binding into the minigame framework. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { bindMinigame } from '@/engine/minigames/bind';
import { coreIgnitionConfigFor } from './config';
import { CORE_IGNITION } from './constants';
import { planCoreIgnition } from './oracle';
import { CORE_IGNITION_PARAMS } from './params';
import { CORE_IGNITION_SIM } from './sim';

/** Until the game answers a trigger, the debug tools start it from the star system hub. */
const coreIgnitionStartable = (state: GameState): boolean => state.gamePhase === 'STAR_SYSTEM_HUB';

export const CORE_IGNITION_BINDING = bindMinigame({
  kind: 'CORE_IGNITION',
  phase: 'MINIGAME',
  assistThreshold: CORE_IGNITION.D100_SUCCESS_THRESHOLD,
  archetype: 'ACTIVITY',
  simRevision: 1,
  triggers: [],
  traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: false },
  startable: coreIgnitionStartable,
  sim: CORE_IGNITION_SIM,
  params: CORE_IGNITION_PARAMS,
  configFor: coreIgnitionConfigFor,
  solve: planCoreIgnition,
  outcomes: {
    win: [{ kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' }],
    lose: [{ kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' }],
  },
  presentation: {
    title: 'Core Ignition',
    log: {
      category: 'exploration',
      entered: 'Core Ignition began',
      won: 'Core Ignition succeeded',
      lost: 'Core Ignition failed',
      assistWon: 'it went your way',
      assistLost: 'it did not go your way',
    },
  },
});
