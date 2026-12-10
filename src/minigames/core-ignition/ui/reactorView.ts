/** The words and number formats of the reactor screen. */
import { MINIGAME } from '@/engine/constants';
import type { ReactorControlId, CoreIgnitionMode } from '../types';
import { CORE_IGNITION_MAX_STEPS, toPermille } from '../sim';

export const CONTROL_COPY: Readonly<
  Record<ReactorControlId, { readonly name: string; readonly effect: string }>
> = {
  INJECT_FUEL: { name: 'Fuel Injector', effect: '+Density, -Temp, +Press' },
  PULSE_HEATING: { name: 'RF Heater', effect: '+Temp, +Pressure' },
  BOOST_MAG_FIELD: { name: 'Mag Field', effect: '-Press, +Density, +Coil' },
  BLEED_PLASMA: { name: 'Bleed Valve', effect: '-Press, -Density, -Temp' },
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

/** Q from hundredths, for example 180 reads as 1.80Q. */
export function formatQ(hundredths: number): string {
  return `${(hundredths / 100).toFixed(2)}Q`;
}

/** Steps as seconds, one decimal place. */
export function formatSeconds(steps: number): string {
  return `${(steps / MINIGAME.STEPS_PER_SECOND).toFixed(1)} s`;
}

export function secondsLeft(step: number): number {
  return Math.ceil((CORE_IGNITION_MAX_STEPS - step) / MINIGAME.STEPS_PER_SECOND);
}

/** A gauge's reading as a whole percent of its range. */
export function gaugePercent(units: number): number {
  return Math.min(100, Math.max(0, Math.round(toPermille(units) / 10)));
}
