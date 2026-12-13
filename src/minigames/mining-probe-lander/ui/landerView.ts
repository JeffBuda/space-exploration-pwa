/** Display units and copy for the Mining Probe Lander: the sim counts milli-units and mm/s. */
import { MINIGAME } from '@/engine/constants';
import { LANDER_MAX_STEPS } from '../sim';
import type { LanderMode, LanderSimState } from '../types';
import type { AssistRoll, MinigameResult } from '@/engine/minigames/minigame.types';

/** Live readouts in the units the player reads (metres, m/s, percent). */
export interface LanderTelemetry {
  readonly altitude: number;
  readonly vx: number;
  readonly vy: number;
  readonly fuel: number;
  /** Seconds until the flight ceiling ends the run, from the sim's step count. */
  readonly secondsLeft: number;
}

export const toMetersPerSecond = (milli: number): number => milli / 1000;

export function toTelemetry(state: LanderSimState, altitude: number): LanderTelemetry {
  return {
    altitude,
    vx: toMetersPerSecond(state.vx),
    vy: toMetersPerSecond(state.vy),
    fuel: state.fuel / 1000,
    secondsLeft: Math.max(0, LANDER_MAX_STEPS - state.step) / MINIGAME.STEPS_PER_SECOND,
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

export const isCrash = (mode: LanderMode): boolean => mode !== 'FLYING' && mode !== 'LANDED';

export function landerModeText(mode: LanderMode): string {
  return CRASH_TEXT[mode];
}

/** Touchdown speeds from a held final state (mm/s), when it carries them. */
function touchdownSpeeds(
  finalState: unknown
): { readonly vx: number; readonly vy: number } | undefined {
  if (typeof finalState !== 'object' || finalState === null) return undefined;
  if (!('vx' in finalState) || !('vy' in finalState)) return undefined;
  const { vx, vy } = finalState;
  return typeof vx === 'number' && typeof vy === 'number' ? { vx, vy } : undefined;
}

/** The Results lines for a played landing: touchdown speeds on a win, the crash cause on a loss. */
export function landerSummaryLines(result: MinigameResult, finalState: unknown): readonly string[] {
  if (result.won) {
    const speeds = touchdownSpeeds(finalState);
    if (!speeds) return [];
    return [
      `Touchdown at ${toMetersPerSecond(speeds.vy).toFixed(1)} m/s down, ${toMetersPerSecond(speeds.vx).toFixed(1)} m/s drift.`,
    ];
  }
  const cause = Object.entries(CRASH_TEXT).find(([mode]) => mode === result.finalMode)?.[1];
  return cause ? [cause] : [];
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
