/** Orbital Planet Scanr's binding into the minigame framework. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { bindMinigame } from '@/engine/minigames/bind';
import { orbitalPlanetScanrConfigFor } from './config';
import { ORBITAL_PLANET_SCANR } from './constants';
import { ORBITAL_PLANET_SCANR_PARAMS } from './params';
import { ORBITAL_PLANET_SCANR_SIM } from './sim';

/** Until the game answers a trigger, the debug tools start it from the star system hub. */
const orbitalPlanetScanrStartable = (state: GameState): boolean =>
  state.gamePhase === 'STAR_SYSTEM_HUB';

export const ORBITAL_PLANET_SCANR_BINDING = bindMinigame({
  kind: 'ORBITAL_PLANET_SCANR',
  phase: 'MINIGAME',
  assistThreshold: ORBITAL_PLANET_SCANR.D100_SUCCESS_THRESHOLD,
  archetype: 'ACTIVITY',
  simRevision: 1,
  triggers: [],
  traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: false },
  startable: orbitalPlanetScanrStartable,
  sim: ORBITAL_PLANET_SCANR_SIM,
  params: ORBITAL_PLANET_SCANR_PARAMS,
  configFor: orbitalPlanetScanrConfigFor,
  solve: (config) =>
    Array.from({ length: config.targetResolutionSteps }, (_, scan) => ({
      step: scan * config.scanGapSteps,
      input: 'SCAN' as const,
    })),
  outcomes: {
    win: [{ kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' }],
    lose: [{ kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' }],
  },
  presentation: {
    title: 'Orbital Planet Scanr',
    log: {
      category: 'exploration',
      entered: 'Orbital planet scan began',
      won: 'Planet scanned at full resolution',
      lost: 'Scan timed out before the planet came into focus',
      assistWon: 'it went your way',
      assistLost: 'it did not go your way',
    },
  },
});
