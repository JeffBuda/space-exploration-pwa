/** The screens of the games, one group per game. The shell imports a game's UI only through this file. */
import type { MinigameKind } from '@/engine/minigames/minigame.types';
import { lazyMinigameUi } from '@/minigames/host/lazyMinigameUi';
import type { MinigameUi } from '@/minigames/host/hostTypes';
export { describeLostLanding } from '@/minigames/mining-probe-lander/ui/landerView';

/** The screens of the games, by kind; each game's code loads when it is first opened. */
export const MINIGAME_UIS: Readonly<Partial<Record<MinigameKind, MinigameUi>>> = {
  // BEGIN GENERATED: MINIGAME_UIS
  CAPITAL_ENCOUNTER: lazyMinigameUi(() =>
    import('@/minigames/capital-encounter/ui/capitalEncounterUi').then(
      (module) => module.CAPITAL_ENCOUNTER_UI
    )
  ),
  CARGO_SNAG: lazyMinigameUi(() =>
    import('@/minigames/cargo-snag/ui/cargoSnagUi').then((module) => module.CARGO_SNAG_UI)
  ),
  CORE_IGNITION: lazyMinigameUi(() =>
    import('@/minigames/core-ignition/ui/coreIgnitionUi').then((module) => module.CORE_IGNITION_UI)
  ),
  MINING_PROBE_LANDER: lazyMinigameUi(() =>
    import('@/minigames/mining-probe-lander/ui/landerUi').then((module) => module.LANDER_UI)
  ),
  ORBITAL_PLANET_SCANR: lazyMinigameUi(() =>
    import('@/minigames/orbital-planet-scanr/ui/orbitalPlanetScanrUi').then(
      (module) => module.ORBITAL_PLANET_SCANR_UI
    )
  ),
  PASSWORD_HAXR: lazyMinigameUi(() =>
    import('@/minigames/password-haxr/ui/passwordHaxrUi').then((module) => module.PASSWORD_HAXR_UI)
  ),
  SIGNAL_JAMMER: lazyMinigameUi(() =>
    import('@/minigames/signal-jammer/ui/signalJammerUi').then((module) => module.SIGNAL_JAMMER_UI)
  ),
  SOLDIERING_CIRCUIT: lazyMinigameUi(() =>
    import('@/minigames/soldiering-circuit/ui/soldieringCircuitUi').then(
      (module) => module.SOLDIERING_CIRCUIT_UI
    )
  ),
  // END GENERATED: MINIGAME_UIS
};

/** Fetches every game's chunk in the background, so a first practice launch never waits on the network. */
export function preloadMinigameUis(): Promise<void> {
  return Promise.all(
    Object.values(MINIGAME_UIS).map((ui) => ui.preload?.() ?? Promise.resolve())
  ).then(() => undefined);
}
