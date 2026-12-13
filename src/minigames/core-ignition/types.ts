/** Leaf types for Core Ignition. Gauges are whole numbers; see reactor.ts for their unit. */

export type ReactorControlId = 'INJECT_FUEL' | 'PULSE_HEATING' | 'BOOST_MAG_FIELD' | 'BLEED_PLASMA';

export interface Gauges {
  readonly plasmaTemp: number;
  readonly fuelDensity: number;
  readonly wallPressure: number;
  readonly coilHeat: number;
}

export interface CoreIgnitionBand {
  readonly min: number;
  readonly max: number;
}

export interface CoreIgnitionConfig {
  /** Steps of net-positive ignition (Q at or above 1.00) needed to win. */
  readonly targetBurnSteps: number;
  /** Fixed steps the ignition window stays open. */
  readonly windowSteps: number;
  /** The plasma-temperature ignition band, in permille. */
  readonly tempBand: CoreIgnitionBand;
  /** The fuel-density ignition band, in permille. */
  readonly densityBand: CoreIgnitionBand;
  /** Permille outside a band at which that band's score reaches zero. */
  readonly bandFalloff: number;
  /** Drift per second, in permille, per gauge (wall pressure has none: it is load-coupled). */
  readonly driftPerSecond: Readonly<Omit<Gauges, 'wallPressure'>>;
  /** What each control does to the gauges, in permille. */
  readonly controlEffects: Readonly<Record<ReactorControlId, Gauges>>;
}

export type CoreIgnitionMode = 'PLAYING' | 'WON' | 'BREACH' | 'QUENCH' | 'TIMED_OUT';

export interface CoreIgnitionSimState {
  readonly mode: CoreIgnitionMode;
  /** Fixed steps run so far. */
  readonly step: number;
  /** Steps of ignition banked so far, capped at the target. */
  readonly burnSteps: number;
  readonly gauges: Gauges;
}

export type CoreIgnitionInput = ReactorControlId;
