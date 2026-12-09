/** Display units and copy for the Mining Probe Lander: the sim counts milli-units and mm/s. */
import type { LanderMode, LanderSimState } from '@/minigames/mining-probe-lander/types';
import type { AssistRoll, MinigameResult } from '@/engine/minigames/minigame.types';

/** Live readouts in the units the player reads (metres, m/s, percent). */
export interface LanderTelemetry {
  readonly altitude: number;
  readonly vx: number;
  readonly vy: number;
  readonly fuel: number;
}

export const toMetersPerSecond = (milli: number): number => milli / 1000;

export function toTelemetry(state: LanderSimState, altitude: number): LanderTelemetry {
  return {
    altitude,
    vx: toMetersPerSecond(state.vx),
    vy: toMetersPerSecond(state.vy),
    fuel: state.fuel / 1000,
  };
}

const CRASH_TEXT: Readonly<Record<LanderMode, string>> = {
  FLYING: 'The probe is still in flight.',
  LANDED: 'Landing struts locked cleanly onto the flat pad.',
  CRASHED_IMPACT: 'Vertical descent speed was too high on contact.',
  CRASHED_DRIFT: 'Horizontal drift sheared the landing struts on contact.',
  CRASHED_IMPACT_DRIFT: 'Descent speed and lateral drift both exceeded hull tolerance.',
  CRASHED_UNEVEN: 'The probe touched down on uneven ground, off the flat pad.',
  CRASHED_OUT_OF_RANGE: 'The probe drifted out of telemetry range.',
  TIMED_OUT: 'The flight ran out of time before touchdown.',
};

/** True when the attempt `context` (see `landerContext`) belongs to the body `bodyId`. */
export const isLanderContextFor = (context: string, bodyId: string): boolean =>
  context.startsWith(`${bodyId}|`);

export const isCrash = (mode: LanderMode): boolean => mode !== 'FLYING' && mode !== 'LANDED';

export function landerModeText(mode: LanderMode): string {
  return CRASH_TEXT[mode];
}

/** One sentence for why the last landing was lost, shown back in orbit; null when it was not lost. */
export function describeLostLanding(
  result: MinigameResult | null | undefined,
  assist: AssistRoll | null
): string | null {
  if (!result || result.won) return null;
  if (result.finalMode === 'ASSIST' && assist) {
    return `d100 roll ${String(assist.roll)} missed the target of ${String(assist.threshold)}. The probe was lost.`;
  }
  if (result.finalMode === 'ABANDONED') return 'Landing called off. The probe was lost.';
  const cause = Object.entries(CRASH_TEXT).find(([mode]) => mode === result.finalMode)?.[1];
  return `Probe lost. ${cause ?? 'The landing failed.'}`;
}
