/** The oracle: a fixed policy that plans the controls which win, by running the same sim the player runs. */
import { CORE_IGNITION, REACTOR } from './constants';
import { CORE_IGNITION_SIM, stepCoreIgnition, toPermille } from './sim';
import type { CoreIgnitionConfig, CoreIgnitionInput, CoreIgnitionSimState, Gauges } from './types';

export interface PlannedControl {
  readonly step: number;
  readonly input: CoreIgnitionInput;
}

interface PlanProgress {
  readonly state: CoreIgnitionSimState;
  readonly plan: readonly PlannedControl[];
}

function inBand(value: number, band: { readonly min: number; readonly max: number }): boolean {
  return value >= band.min && value <= band.max;
}

/** The control that brings the reactor back toward the ignition band, or null when it is steady. */
export function selectOracleControl(
  gauges: Gauges,
  config?: CoreIgnitionConfig
): CoreIgnitionInput | null {
  const temp = toPermille(gauges.plasmaTemp);
  const density = toPermille(gauges.fuelDensity);
  const pressure = toPermille(gauges.wallPressure);
  const coil = toPermille(gauges.coilHeat);
  const tempBand = config?.tempBand ?? { min: REACTOR.TEMP_BAND.MIN, max: REACTOR.TEMP_BAND.MAX };
  const densityBand = config?.densityBand ?? {
    min: REACTOR.DENSITY_BAND.MIN,
    max: REACTOR.DENSITY_BAND.MAX,
  };
  if (pressure >= 840) return coil >= 820 ? 'BLEED_PLASMA' : 'BOOST_MAG_FIELD';
  if (coil >= 860) return pressure >= 800 ? 'BLEED_PLASMA' : null;
  if (temp < tempBand.min) return 'PULSE_HEATING';
  if (density < densityBand.min) return 'INJECT_FUEL';
  if (!inBand(temp, tempBand) || !inBand(density, densityBand)) {
    return 'BLEED_PLASMA';
  }
  return null;
}

function advance(config: CoreIgnitionConfig, progress: PlanProgress, step: number): PlanProgress {
  const decide =
    progress.state.mode === 'PLAYING' && step % CORE_IGNITION.ORACLE_DECISION_STEPS === 0;
  const control = decide ? selectOracleControl(progress.state.gauges, config) : null;
  const state = stepCoreIgnition(config, progress.state, control);
  const plan = control === null ? progress.plan : [...progress.plan, { step, input: control }];
  return { state, plan };
}

/** The controls the oracle logs for `config`, each at the step it lands on. */
export function planCoreIgnition(config: CoreIgnitionConfig): readonly PlannedControl[] {
  const steps = Array.from({ length: config.windowSteps }, (_, step) => step);
  const start: PlanProgress = { state: CORE_IGNITION_SIM.init(config), plan: [] };
  return steps.reduce((progress, step) => advance(config, progress, step), start).plan;
}
