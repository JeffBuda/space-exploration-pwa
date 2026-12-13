import type { Gauges, ReactorControlId } from './types';

/** Core Ignition: keep the reactor in its ignition band long enough to bank the burn target before the window closes. */
export const CORE_IGNITION = {
  DURATION_SECONDS: { MIN: 10, MAX: 30, DEFAULT: 20 },
  TARGET_BURN_SECONDS: { DEFAULT: 5, MIN: 3, MAX: 8 },
  /** A d100 skip roll at or above this wins. */
  D100_SUCCESS_THRESHOLD: 50,
  /** The oracle chooses a control this often, in steps (250 ms). */
  ORACLE_DECISION_STEPS: 15,
} as const;

/** Gauges read 0 to PERMILLE_MAX. The bands, drifts and start values are in permille. */
export const REACTOR = {
  PERMILLE_MAX: 1000,
  START: { plasmaTemp: 440, fuelDensity: 400, wallPressure: 260, coilHeat: 120 },
  TEMP_BAND: { MIN: 600, MAX: 850 },
  DENSITY_BAND: { MIN: 550, MAX: 800 },
  /** How far outside a band a gauge can sit before its score falls to zero, in permille. */
  BAND_FALLOFF: 450,
  /** Q is in hundredths; this is 1.00 Q, the line below which no burn is banked. */
  IGNITION_Q: 100,
  Q_PEAK: 180,
  PRESSURE_PENALTY: { FROM: 750, POINTS: 600, OVER: 250 },
  /** Drift per second, in permille. */
  DRIFT_PER_SECOND: { plasmaTemp: -26, fuelDensity: -20, coilHeat: -48 },
  /** Wall pressure drifts by (plasma x density load - LOAD_NEUTRAL) x LOAD_RATE per second. */
  PRESSURE_LOAD: { NEUTRAL: 260, RATE: 1 },
} as const;

export const CONTROL_EFFECTS: Readonly<Record<ReactorControlId, Gauges>> = {
  INJECT_FUEL: { plasmaTemp: -30, fuelDensity: 115, wallPressure: 50, coilHeat: 0 },
  PULSE_HEATING: { plasmaTemp: 130, fuelDensity: 0, wallPressure: 70, coilHeat: 0 },
  BOOST_MAG_FIELD: { plasmaTemp: 0, fuelDensity: 40, wallPressure: -125, coilHeat: 110 },
  BLEED_PLASMA: { plasmaTemp: -40, fuelDensity: -90, wallPressure: -150, coilHeat: 0 },
};

/** The order a control is logged in: its index plus one. */
export const CONTROL_ORDER: readonly ReactorControlId[] = [
  'INJECT_FUEL',
  'PULSE_HEATING',
  'BOOST_MAG_FIELD',
  'BLEED_PLASMA',
];
