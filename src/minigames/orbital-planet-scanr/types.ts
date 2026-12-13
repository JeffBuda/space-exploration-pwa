/** Leaf types for Orbital Planet Scanr. */
import type { BodyVisualSpec } from '@/engine/celestialAppearance';

export interface OrbitalPlanetScanrConfig {
  /** Fixed steps the scan window stays open. */
  readonly windowSteps: number;
  /** Scans that reach full resolution. */
  readonly targetResolutionSteps: number;
  /** A scan sooner than this after the last counted one is ignored. */
  readonly scanGapSteps: number;
}

/** The config as the screen sees it: the sim's config and the body to bring into focus. */
export interface OrbitalPlanetScanrViewConfig extends OrbitalPlanetScanrConfig {
  readonly visualSpec: BodyVisualSpec;
}

export type OrbitalPlanetScanrMode = 'SCANNING' | 'WON' | 'LOST';

export interface OrbitalPlanetScanrSimState {
  readonly mode: OrbitalPlanetScanrMode;
  /** Fixed steps run so far. */
  readonly step: number;
  /** Counted scans so far, toward `targetResolutionSteps`. */
  readonly scanProgress: number;
  /** The first step at which a scan counts again. */
  readonly readyAt: number;
}

export type OrbitalPlanetScanrInput = 'SCAN';
