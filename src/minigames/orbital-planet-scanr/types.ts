/** Leaf types for Orbital Planet Scanr. */

/** A tilted ring system, in permille of the picture's half-width. */
export interface PlanetRing {
  /** Whole degrees from -34 to +34. */
  readonly tiltDegrees: number;
  readonly innerRadius: number;
  readonly outerRadius: number;
  /** Minor axis as a whole percent of the major axis. */
  readonly flatnessPercent: number;
  readonly seed: number;
}

/** A cyclone that twists the cloud bands around its centre (permille of the planet's radius). */
export interface PlanetEddy {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** Whole degrees of twist at the centre; negative turns the other way. */
  readonly twistDegrees: number;
}

export interface PlanetAppearance {
  readonly paletteId: number;
  readonly bandCount: number;
  readonly noiseSeed: number;
  readonly rings: readonly PlanetRing[];
  readonly eddies: readonly PlanetEddy[];
}

export interface OrbitalPlanetScanrConfig {
  /** Scans that reach full resolution. */
  readonly targetResolutionSteps: number;
  /** A scan sooner than this after the last counted one is ignored. */
  readonly scanGapSteps: number;
}

/** The config as the screen sees it: the sim's config and the planet to bring into focus. */
export interface OrbitalPlanetScanrViewConfig extends OrbitalPlanetScanrConfig {
  readonly planet: PlanetAppearance;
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
