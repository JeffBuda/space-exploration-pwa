import { createMinigameUi } from '@/minigames/host/createMinigameUi';
import type { MinigameView } from '@/minigames/host/hostTypes';
import { orbitalPlanetScanrConfigFor } from '../config';
import { ORBITAL_PLANET_SCANR_BINDING } from '../def';
import { ORBITAL_PLANET_SCANR } from '../constants';
import { ORBITAL_PLANET_SCANR_SIM } from '../sim';
import type {
  OrbitalPlanetScanrViewConfig,
  OrbitalPlanetScanrInput,
  OrbitalPlanetScanrSimState,
} from '../types';
import { bodyVisualSpecFromCourse } from '@/components/celestial/bodyVisualSpecFromCourse';
import { OrbitalPlanetScanrHostView } from './OrbitalPlanetScanrHostView';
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
  configFor: (key, params, course) => ({
    ...orbitalPlanetScanrConfigFor(key, params),
    visualSpec: bodyVisualSpecFromCourse(course, key, ORBITAL_PLANET_SCANR_BINDING.kind),
  }),
  useControls: useOrbitalPlanetScanrControls,
  View: OrbitalPlanetScanrHostView,
};

/** Orbital Planet Scanr on the host: the tap button, and the d100 skip in the dock. */
export const ORBITAL_PLANET_SCANR_UI = createMinigameUi(VIEW, {
  roll: `Roll d100 instead (${ORBITAL_PLANET_SCANR.D100_SUCCESS_THRESHOLD}+ wins)`,
});
