/** The words, number formats and gauge copy of the reactor screen. */
import { MINIGAME } from '@/engine/constants';
import type { StatusTone } from '@/components/elements/StatusBadge';
import { REACTOR } from '../constants';
import { CORE_IGNITION_MAX_STEPS, toPermille } from '../sim';
import type { CoreIgnitionMode, Gauges, ReactorControlId } from '../types';

export const CONTROL_COPY: Readonly<
  Record<
    ReactorControlId,
    {
      readonly name: string;
      readonly chip: string;
      readonly chipTone: StatusTone;
      readonly effect: string;
    }
  >
> = {
  INJECT_FUEL: {
    name: 'Inject D-T Fuel',
    chip: '+DENS',
    chipTone: 'neutral',
    effect: '+density · −temp · +beta',
  },
  PULSE_HEATING: {
    name: 'Pulse RF Heater',
    chip: '+TEMP',
    chipTone: 'caution',
    effect: '+temp · +beta',
  },
  BOOST_MAG_FIELD: {
    name: 'Boost Mag Field',
    chip: '+BETA',
    chipTone: 'action',
    effect: '−beta · +density · +coil',
  },
  BLEED_PLASMA: {
    name: 'Bleed Plasma',
    chip: 'VENT',
    chipTone: 'danger',
    effect: '−beta · −density · −temp',
  },
};

export const ENDED_COPY: Readonly<
  Record<Exclude<CoreIgnitionMode, 'PLAYING'>, { readonly title: string; readonly detail: string }>
> = {
  WON: {
    title: 'Ignition Achieved — Reactor Stabilized',
    detail: 'Reactor ignition verified. The host resolves the outcome.',
  },
  BREACH: {
    title: 'Containment Breach — Wall Pressure Limit Reached',
    detail: 'The core did not hold ignition within limits.',
  },
  QUENCH: {
    title: 'Magnet Quench — Coil Heat Limit Reached',
    detail: 'The core did not hold ignition within limits.',
  },
  TIMED_OUT: {
    title: 'Window Expired — Ignition Target Not Reached',
    detail: 'The core did not hold ignition within limits.',
  },
};

export type GaugeRule =
  | { readonly kind: 'band'; readonly min: number; readonly max: number }
  | { readonly kind: 'limit'; readonly caution: number; readonly danger: number };

export interface GaugeSpec {
  readonly key: keyof Gauges;
  readonly name: string;
  readonly limit: string;
  readonly rule: GaugeRule;
}

const FULL_PERCENT = REACTOR.PERMILLE_MAX / 10;

/**
 * Where a limit gauge turns caution or danger in color only. The sim owns the real limits (a
 * breach or a quench at 100%); these thresholds just warn before them.
 */
const WARNING = {
  wallPressure: { caution: REACTOR.PRESSURE_PENALTY.FROM / 10, danger: 90 },
  coilHeat: { caution: 70, danger: 90 },
} as const;

/** A permille band as a percent range, for example 60–85. */
export function bandLabel(range: { readonly MIN: number; readonly MAX: number }): string {
  return `${range.MIN / 10}–${range.MAX / 10}%`;
}

/** The gauge specs for a run's ignition bands; the untuned bands are the default. */
export function gaugeSpecsFor(
  tempBand: { readonly min: number; readonly max: number },
  densityBand: { readonly min: number; readonly max: number }
): readonly GaugeSpec[] {
  return [
    {
      key: 'plasmaTemp',
      name: 'Plasma temp',
      limit: `OPT ${bandLabel({ MIN: tempBand.min, MAX: tempBand.max })}`,
      rule: { kind: 'band', min: tempBand.min / 10, max: tempBand.max / 10 },
    },
    {
      key: 'fuelDensity',
      name: 'Fuel density',
      limit: `OPT ${bandLabel({ MIN: densityBand.min, MAX: densityBand.max })}`,
      rule: { kind: 'band', min: densityBand.min / 10, max: densityBand.max / 10 },
    },
    {
      key: 'wallPressure',
      name: 'Wall pressure',
      limit: `BREACH ${FULL_PERCENT}%`,
      rule: { kind: 'limit', ...WARNING.wallPressure },
    },
    {
      key: 'coilHeat',
      name: 'Coil thermal',
      limit: `QUENCH ${FULL_PERCENT}%`,
      rule: { kind: 'limit', ...WARNING.coilHeat },
    },
  ];
}

export const GAUGE_SPECS: readonly GaugeSpec[] = gaugeSpecsFor(
  { min: REACTOR.TEMP_BAND.MIN, max: REACTOR.TEMP_BAND.MAX },
  { min: REACTOR.DENSITY_BAND.MIN, max: REACTOR.DENSITY_BAND.MAX }
);

/** Q from hundredths, for example 180 reads as Q 1.80. */
export function formatQ(hundredths: number): string {
  return `Q ${(hundredths / 100).toFixed(2)}`;
}

/** Steps as seconds, one decimal place, for example 300 reads as 5.0s. */
export function formatSeconds(steps: number): string {
  return `${(steps / MINIGAME.STEPS_PER_SECOND).toFixed(1)}s`;
}

/** The window still open, counted down from the run's window (the static ceiling by default). */
export function formatRemaining(
  step: number,
  windowSteps: number = CORE_IGNITION_MAX_STEPS
): string {
  return formatSeconds(Math.max(0, windowSteps - step));
}

/** A gauge's reading as a whole percent of its range. */
export function gaugePercent(units: number): number {
  return Math.min(100, Math.max(0, Math.round(toPermille(units) / 10)));
}

/** The banked burn reading of a played run, when the held final state carries it. */
export function burnBanked(finalState: unknown): number | undefined {
  if (typeof finalState !== 'object' || finalState === null || !('burnSteps' in finalState)) {
    return undefined;
  }
  const { burnSteps } = finalState;
  return typeof burnSteps === 'number' ? burnSteps : undefined;
}
