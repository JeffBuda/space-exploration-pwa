/**
 * Core Ignition as an extended state machine. PLAYING until the burn target is banked (WON), a hazard
 * trips (BREACH or QUENCH) or the window closes (TIMED_OUT). Integer-only, so every engine agrees.
 */
import { MINIGAME } from '@/engine/constants';
import type { MinigameSim } from '@/engine/minigames/minigame.sim.types';
import type { MinigameTransition } from '@/engine/minigames/minigame.types';
import { CONTROL_EFFECTS, CONTROL_ORDER, CORE_IGNITION, REACTOR } from './constants';
import type {
  CoreIgnitionConfig,
  CoreIgnitionInput,
  CoreIgnitionMode,
  CoreIgnitionSimState,
  Gauges,
  ReactorControlId,
} from './types';

/**
 * Reactor physics. A gauge is stored in units of 1/STEPS_PER_SECOND permille, so a drift of N permille
 * per second is exactly N units per fixed step and every step stays an integer.
 */
const UNITS = MINIGAME.STEPS_PER_SECOND;
const GAUGE_MAX = REACTOR.PERMILLE_MAX * UNITS;

export type HazardMode = 'BREACH' | 'QUENCH';

export function startGauges(): Gauges {
  const start = REACTOR.START;
  return {
    plasmaTemp: start.plasmaTemp * UNITS,
    fuelDensity: start.fuelDensity * UNITS,
    wallPressure: start.wallPressure * UNITS,
    coilHeat: start.coilHeat * UNITS,
  };
}

export function toPermille(units: number): number {
  return Math.round(units / UNITS);
}

function clampGauge(units: number): number {
  return Math.min(GAUGE_MAX, Math.max(0, units));
}

export function applyControl(
  gauges: Gauges,
  control: ReactorControlId,
  config?: CoreIgnitionConfig
): Gauges {
  const effect = (config?.controlEffects ?? CONTROL_EFFECTS)[control];
  return {
    plasmaTemp: clampGauge(gauges.plasmaTemp + effect.plasmaTemp * UNITS),
    fuelDensity: clampGauge(gauges.fuelDensity + effect.fuelDensity * UNITS),
    wallPressure: clampGauge(gauges.wallPressure + effect.wallPressure * UNITS),
    coilHeat: clampGauge(gauges.coilHeat + effect.coilHeat * UNITS),
  };
}

export function drift(gauges: Gauges, config?: CoreIgnitionConfig): Gauges {
  const coupledLoad = Math.round(
    (toPermille(gauges.plasmaTemp) * toPermille(gauges.fuelDensity)) / REACTOR.PERMILLE_MAX
  );
  const pressureRate = (coupledLoad - REACTOR.PRESSURE_LOAD.NEUTRAL) * REACTOR.PRESSURE_LOAD.RATE;
  const perSecond = config?.driftPerSecond ?? REACTOR.DRIFT_PER_SECOND;
  return {
    plasmaTemp: clampGauge(gauges.plasmaTemp + perSecond.plasmaTemp),
    fuelDensity: clampGauge(gauges.fuelDensity + perSecond.fuelDensity),
    wallPressure: clampGauge(gauges.wallPressure + pressureRate),
    coilHeat: clampGauge(gauges.coilHeat + perSecond.coilHeat),
  };
}

export function hazard(gauges: Gauges): HazardMode | null {
  if (gauges.wallPressure >= GAUGE_MAX) return 'BREACH';
  if (gauges.coilHeat >= GAUGE_MAX) return 'QUENCH';
  return null;
}

function bandScore(value: number, min: number, max: number, falloff: number): number {
  if (value >= min && value <= max) return REACTOR.PERMILLE_MAX;
  const distance = value < min ? min - value : value - max;
  const penalty = Math.round((distance * REACTOR.PERMILLE_MAX) / falloff);
  return Math.max(0, REACTOR.PERMILLE_MAX - penalty);
}

function pressurePenalty(pressure: number): number {
  const { FROM, POINTS, OVER } = REACTOR.PRESSURE_PENALTY;
  return pressure > FROM ? Math.round(((pressure - FROM) * POINTS) / OVER) : 0;
}

/** Q in hundredths: the temperature and density bands multiply, then wall pressure takes a cut. */
export function qFactorHundredths(gauges: Gauges, config?: CoreIgnitionConfig): number {
  const temp = toPermille(gauges.plasmaTemp);
  const density = toPermille(gauges.fuelDensity);
  const tempBand = config?.tempBand ?? { min: REACTOR.TEMP_BAND.MIN, max: REACTOR.TEMP_BAND.MAX };
  const densityBand = config?.densityBand ?? {
    min: REACTOR.DENSITY_BAND.MIN,
    max: REACTOR.DENSITY_BAND.MAX,
  };
  const falloff = config?.bandFalloff ?? REACTOR.BAND_FALLOFF;
  const tScore = bandScore(temp, tempBand.min, tempBand.max, falloff);
  const dScore = bandScore(density, densityBand.min, densityBand.max, falloff);
  const synergy = Math.round((tScore * dScore) / REACTOR.PERMILLE_MAX);
  const net = Math.max(0, synergy - pressurePenalty(toPermille(gauges.wallPressure)));
  return Math.round((net * REACTOR.Q_PEAK) / REACTOR.PERMILLE_MAX);
}

/** The static ceiling: the longest window a run can be tuned to. A run's own window is in its config. */
export const CORE_IGNITION_MAX_STEPS =
  CORE_IGNITION.DURATION_SECONDS.MAX * MINIGAME.STEPS_PER_SECOND;

function endedMode(
  state: CoreIgnitionSimState,
  config: CoreIgnitionConfig,
  burnSteps: number,
  step: number
): CoreIgnitionMode {
  const tripped = hazard(state.gauges);
  if (tripped !== null) return tripped;
  if (burnSteps >= config.targetBurnSteps) return 'WON';
  if (step >= config.windowSteps) return 'TIMED_OUT';
  return 'PLAYING';
}

function stepPlaying(
  config: CoreIgnitionConfig,
  state: CoreIgnitionSimState,
  input: CoreIgnitionInput | null
): CoreIgnitionSimState {
  const step = state.step + 1;
  const controlled = input === null ? state.gauges : applyControl(state.gauges, input, config);
  const tripped = hazard(controlled);
  if (tripped !== null)
    return { mode: tripped, step, burnSteps: state.burnSteps, gauges: controlled };

  const earned = qFactorHundredths(controlled, config) >= REACTOR.IGNITION_Q ? 1 : 0;
  const burnSteps = Math.min(config.targetBurnSteps, state.burnSteps + earned);
  const next = { ...state, step, burnSteps, gauges: drift(controlled, config) };
  return { ...next, mode: endedMode(next, config, burnSteps, step) };
}

export function stepCoreIgnition(
  config: CoreIgnitionConfig,
  state: CoreIgnitionSimState,
  input: CoreIgnitionInput | null
): CoreIgnitionSimState {
  return state.mode === 'PLAYING' ? stepPlaying(config, state, input) : state;
}

const TRANSITIONS: readonly MinigameTransition[] = [
  { from: 'PLAYING', to: 'PLAYING', on: 'step' },
  { from: 'PLAYING', to: 'WON', on: 'burn target banked' },
  { from: 'PLAYING', to: 'BREACH', on: 'wall pressure at limit' },
  { from: 'PLAYING', to: 'QUENCH', on: 'coil heat at limit' },
  { from: 'PLAYING', to: 'TIMED_OUT', on: 'window closed' },
];

export const CORE_IGNITION_SIM: MinigameSim<
  CoreIgnitionConfig,
  CoreIgnitionSimState,
  CoreIgnitionInput
> = {
  maxSteps: CORE_IGNITION_MAX_STEPS,
  inputBudget: { maxEvents: MINIGAME.MAX_LOG_EVENTS, arity: 1 },
  transitions: TRANSITIONS,
  init: () => ({ mode: 'PLAYING', step: 0, burnSteps: 0, gauges: startGauges() }),
  step: stepCoreIgnition,
  isTerminal: (state) => state.mode !== 'PLAYING',
  isWin: (state) => state.mode === 'WON',
  decodeInput: (raw) => (raw.length === 1 ? (CONTROL_ORDER[raw[0] - 1] ?? null) : null),
  encodeInput: (control) => [CONTROL_ORDER.indexOf(control) + 1],
};
