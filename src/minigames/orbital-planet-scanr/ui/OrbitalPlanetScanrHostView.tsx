import type { MinigameViewProps } from '@/minigames/host/hostTypes';
import type { OrbitalPlanetScanrViewConfig, OrbitalPlanetScanrSimState } from '../types';
import { OrbitalPlanetScanrScreen } from './OrbitalPlanetScanrScreen';
import type { OrbitalPlanetScanrControls } from './useOrbitalPlanetScanrControls';

/** Orbital Planet Scanr over the host's run. */
export function OrbitalPlanetScanrHostView({
  config,
  stage,
  state,
  controls,
  onStep,
}: MinigameViewProps<
  OrbitalPlanetScanrViewConfig,
  OrbitalPlanetScanrSimState,
  OrbitalPlanetScanrControls
>) {
  return (
    <OrbitalPlanetScanrScreen
      config={config}
      stage={stage}
      state={state}
      controls={controls}
      onStep={onStep}
    />
  );
}
