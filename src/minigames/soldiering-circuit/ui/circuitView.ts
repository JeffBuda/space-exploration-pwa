/** Plain readings of a Soldiering run for the screen: the clock, a gate's label and the verdict line. */
import { MINIGAME } from '@/engine/constants';
import type { GateId, GateThrow, SoldieringCircuitConfig, SoldieringCircuitMode } from '../types';

export function gateLabel(gate: GateId, position: GateThrow): string {
  return `Gate ${gate}: ${position === 1 ? 'BUS A (FWD)' : 'BUS B (ALT)'}`;
}

export function secondsLeft(config: SoldieringCircuitConfig, step: number): number {
  return Math.ceil(Math.max(0, config.windowSteps - step) / MINIGAME.STEPS_PER_SECOND);
}

export function percentOfWindowLeft(config: SoldieringCircuitConfig, step: number): number {
  return Math.round((Math.max(0, config.windowSteps - step) * 100) / config.windowSteps);
}

/** The verdict line, or null while the route is still open. */
export function outcomeLine(mode: SoldieringCircuitMode): string | null {
  switch (mode) {
    case 'ROUTING':
      return null;
    case 'LOCKED':
      return 'Continuity locked: the signal reached SINK';
    case 'FAULTED':
      return 'Ground fault: the signal reached FAULT_GND';
    case 'TIMED_OUT':
      return 'Time expired: the signal never reached SINK';
  }
}
