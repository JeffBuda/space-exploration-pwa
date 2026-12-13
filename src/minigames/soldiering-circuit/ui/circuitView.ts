/** Plain readings of a Soldiering run for the screen: the clock, a gate's label and the verdict line. */
import { MINIGAME } from '@/engine/constants';
import type { MinigameResult } from '@/engine/minigames/minigame.types';
import { ALL_GATE_IDS, FAULT_NODE, SINK_NODE } from '../constants';
import { energizedNodes } from '../sim';
import type {
  GateId,
  GateThrow,
  GateThrows,
  SoldieringCircuitConfig,
  SoldieringCircuitMode,
} from '../types';

/** The window readings need only its length. */
type WindowConfig = Pick<SoldieringCircuitConfig, 'windowSteps'>;

export function gateLabel(gate: GateId, position: GateThrow): string {
  return `Gate ${gate}: ${position === 1 ? 'BUS A (FWD)' : 'BUS B (ALT)'}`;
}

export function secondsLeft(config: WindowConfig, step: number): number {
  return Math.ceil(Math.max(0, config.windowSteps - step) / MINIGAME.STEPS_PER_SECOND);
}

export function percentOfWindowLeft(config: WindowConfig, step: number): number {
  return Math.round((Math.max(0, config.windowSteps - step) * 100) / config.windowSteps);
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isGateThrow = (value: unknown): value is GateThrow => value === 0 || value === 1;

/** The gate throws from a held final state, when it carries a full set of them (a played run only). */
function heldThrows(finalState: unknown): GateThrows | undefined {
  if (!isRecord(finalState) || !('gateThrows' in finalState)) return undefined;
  const { gateThrows } = finalState;
  if (!isRecord(gateThrows)) return undefined;
  const entries = new Map(Object.entries(gateThrows));
  const valid = ALL_GATE_IDS.map((gate) => entries.get(gate)).filter(isGateThrow);
  if (valid.length !== ALL_GATE_IDS.length) return undefined;
  const [G1, G2, G3, G4, G5, G6] = valid;
  return { G1, G2, G3, G4, G5, G6 };
}

/** The Results line for a played Soldiering run: the nodes the signal energized. */
export function soldieringSummaryLines(
  result: MinigameResult,
  finalState: unknown,
  config: SoldieringCircuitConfig
): readonly string[] {
  const gateThrows = heldThrows(finalState);
  if (gateThrows === undefined) return [];
  const nodes = energizedNodes(config.edges, gateThrows);
  const count = `${String(nodes.length)} nodes energized`;
  if (nodes.includes(FAULT_NODE)) return [`${count}; the signal reached ${FAULT_NODE}.`];
  if (result.won && nodes.includes(SINK_NODE))
    return [`${count}; the signal reached ${SINK_NODE}.`];
  return [`${count}.`];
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
