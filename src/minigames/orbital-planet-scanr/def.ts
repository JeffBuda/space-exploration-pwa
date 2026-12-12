/** Orbital Planet Scanr's binding into the minigame framework. */
import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import { bindMinigame, type MinigameEntry } from '@/engine/minigames/bind';
import { orbitalPlanetScanrConfigFor } from './config';
import { ORBITAL_PLANET_SCANR } from './constants';
import { ORBITAL_PLANET_SCANR_PARAMS } from './params';
import { ORBITAL_PLANET_SCANR_SIM } from './sim';

/** The attempt counts against the body being scanned; its course facts fix the body's appearance. */
function scannerEntry(state: GameState): MinigameEntry {
  const bodyId = state.selectedBodyId ?? state.currentLocationId;
  const body = lookup(state.universeBodies, state.currentLocationId)?.find(
    (candidate) => candidate.id === bodyId
  );
  return {
    context: bodyId,
    subject: bodyId,
    course: {
      seed: state.originalSeed,
      bodyId,
      kind: body?.kind ?? 'planet',
    },
  };
}

/** A scan needs an unscanned body in orbit; a scanned one is already known. */
const orbitalPlanetScanrStartable = (state: GameState): boolean =>
  state.gamePhase === 'ORBITING_BODY' &&
  state.selectedBodyId !== null &&
  !state.scannedBodyIds.includes(state.selectedBodyId);

export const ORBITAL_PLANET_SCANR_BINDING = bindMinigame({
  kind: 'ORBITAL_PLANET_SCANR',
  phase: 'MINIGAME',
  assistThreshold: ORBITAL_PLANET_SCANR.D100_SUCCESS_THRESHOLD,
  archetype: 'GATE',
  simRevision: 1,
  triggers: ['BODY_SCAN'],
  traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: false },
  entry: scannerEntry,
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
    win: [{ kind: 'MARK_BODY_SCANNED' }, { kind: 'RETURN_TO', phase: 'ORBITING_BODY' }],
    lose: [{ kind: 'RETURN_TO', phase: 'ORBITING_BODY' }],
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
