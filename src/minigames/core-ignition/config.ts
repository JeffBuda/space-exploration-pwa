/** Core Ignition's config. The reactor starts the same every attempt, so only the params shape it. */
import { MINIGAME } from '@/engine/constants';
import { resolveParams } from '@/engine/minigames/params';
import type { Params } from '@/engine/minigames/minigame.types';
import { CONTROL_EFFECTS, REACTOR } from './constants';
import { CORE_IGNITION_PARAMS } from './params';
import type { CoreIgnitionBand, CoreIgnitionConfig, Gauges } from './types';

const DEFAULT_PARAMS = resolveParams(CORE_IGNITION_PARAMS);
const PERCENT = 100;

const scaled = (value: number, percent: number): number => Math.round((value * percent) / PERCENT);

/** A band widened or narrowed about its centre by `percent` of its width. */
function scaledBand(
  band: { readonly MIN: number; readonly MAX: number },
  percent: number
): CoreIgnitionBand {
  const centre = (band.MIN + band.MAX) / 2;
  const halfWidth = scaled((band.MAX - band.MIN) / 2, percent);
  return { min: centre - halfWidth, max: centre + halfWidth };
}

function scaledGauges(gauges: Gauges, percent: number): Gauges {
  return {
    plasmaTemp: scaled(gauges.plasmaTemp, percent),
    fuelDensity: scaled(gauges.fuelDensity, percent),
    wallPressure: scaled(gauges.wallPressure, percent),
    coilHeat: scaled(gauges.coilHeat, percent),
  };
}

export function coreIgnitionConfigFor(
  _key: string,
  params: Params = DEFAULT_PARAMS
): CoreIgnitionConfig {
  const resolved = resolveParams(CORE_IGNITION_PARAMS, params);
  return {
    targetBurnSteps: resolved.targetBurnSeconds * MINIGAME.STEPS_PER_SECOND,
    windowSteps: resolved.durationSeconds * MINIGAME.STEPS_PER_SECOND,
    tempBand: scaledBand(REACTOR.TEMP_BAND, resolved.bandWidthPercent),
    densityBand: scaledBand(REACTOR.DENSITY_BAND, resolved.bandWidthPercent),
    bandFalloff: scaled(REACTOR.BAND_FALLOFF, resolved.bandWidthPercent),
    driftPerSecond: {
      plasmaTemp: scaled(REACTOR.DRIFT_PER_SECOND.plasmaTemp, resolved.driftPercent),
      fuelDensity: scaled(REACTOR.DRIFT_PER_SECOND.fuelDensity, resolved.driftPercent),
      coilHeat: scaled(REACTOR.DRIFT_PER_SECOND.coilHeat, resolved.driftPercent),
    },
    controlEffects: {
      INJECT_FUEL: scaledGauges(CONTROL_EFFECTS.INJECT_FUEL, resolved.controlEffectPercent),
      PULSE_HEATING: scaledGauges(CONTROL_EFFECTS.PULSE_HEATING, resolved.controlEffectPercent),
      BOOST_MAG_FIELD: scaledGauges(CONTROL_EFFECTS.BOOST_MAG_FIELD, resolved.controlEffectPercent),
      BLEED_PLASMA: scaledGauges(CONTROL_EFFECTS.BLEED_PLASMA, resolved.controlEffectPercent),
    },
  };
}
