import { MINIGAME } from '@/engine/constants';
import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { orbitalPlanetScanrConfigFor } from '../config';
import { ORBITAL_PLANET_SCANR } from '../constants';
import { ORBITAL_PLANET_SCANR_SIM } from '../sim';
import type {
  OrbitalPlanetScanrViewConfig,
  OrbitalPlanetScanrInput,
  OrbitalPlanetScanrSimState,
} from '../types';
import { bodyVisualSpecFromCourse } from '@/components/celestial/bodyVisualSpecFromCourse';
import { OrbitalPlanetScanrHostView } from './OrbitalPlanetScanrHostView';
import { scanrSummaryLines } from './orbitalPlanetScanrView';
import {
  useOrbitalPlanetScanrControls,
  type OrbitalPlanetScanrControls,
} from './useOrbitalPlanetScanrControls';

const VIEW: MinigameView<
  OrbitalPlanetScanrViewConfig,
  OrbitalPlanetScanrSimState,
  OrbitalPlanetScanrInput,
  OrbitalPlanetScanrControls
> = {
  sim: ORBITAL_PLANET_SCANR_SIM,
  instructions: (config, ctx) => ({
    title: `Scan ${ctx.bodyName}`,
    startLabel: 'Scan',
    body: [
      `Tap Scan to sharpen ${ctx.bodyName} to full resolution: ${String(config.targetResolutionSteps)} counted scans inside ${String(config.windowSteps / MINIGAME.STEPS_PER_SECOND)} seconds.`,
      'A scan made too soon after the previous counted one does not register, so pace your taps.',
    ],
    controls: 'Tap Scan, or press Space or Enter.',
  }),
  summarizeResult: (_result, finalState, config) => scanrSummaryLines(finalState, config),
  configFor: (key, params, course) => ({
    ...orbitalPlanetScanrConfigFor(key, params),
    visualSpec: bodyVisualSpecFromCourse(course, key),
  }),
  useControls: useOrbitalPlanetScanrControls,
  View: OrbitalPlanetScanrHostView,
};

/** Orbital Planet Scanr on the host: the planet and the Scan button; start verb and Flip a Quark live in the stage shell. */
export const ORBITAL_PLANET_SCANR_UI = createMinigameUi(VIEW, {
  roll: (threshold = ORBITAL_PLANET_SCANR.D100_SUCCESS_THRESHOLD) =>
    `Flip a Quark (${threshold}+ in focus)`,
});
