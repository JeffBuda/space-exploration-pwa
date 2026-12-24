/**
 * Pure presentation view models for AutoPylot (`pybot`): status labels, Star Map pill state
 * (with charter progress, holding/completed badges, and status reason), and StarBot status rows.
 */
import type { GameState, PyBotMode, PyBotSlice } from '@/engine/gameStateMachine.types';
import type { CopilotCardRow } from './copilotTypes';
import { formatWholeNumber } from './formatNumber';
import {
  AUTOPYLOT_OBJECTIVE_LABELS,
  readOrdersFromMemory,
  readScriptStatusFromMemory,
  type AutoPylotCharterState,
} from './pybotCharterConfig';

const MODE_LABELS: Readonly<Record<PyBotMode, string>> = {
  IDLE: 'Idle',
  ACTIVE: 'Running',
  PAUSED: 'Paused',
  FAULT: 'Fault',
  ENDED: 'Ended',
};

export function pybotModeLabel(mode: PyBotMode): string {
  return MODE_LABELS[mode];
}

export type PyBotPillTone = 'neutral' | 'active' | 'paused' | 'fault' | 'completed';

export type PyBotPillControl = 'pause' | 'resume';

export interface PyBotPillAction {
  readonly control: PyBotPillControl;
  readonly label: string;
}

export interface PyBotPillView {
  readonly badge: 'IDLE' | 'RUNNING' | 'HOLDING' | 'PAUSED' | 'COMPLETED' | 'FAULT';
  readonly tone: PyBotPillTone;
  readonly scriptName: string;
  readonly progress: string | null;
  readonly detail: string;
  readonly action: PyBotPillAction | null;
}

/** The counts of a charter's progress, e.g. "1/3 sys · 1/10 hops", without the objective name. */
export function charterCountsLabel(charter: AutoPylotCharterState, maxHops: number): string {
  if (charter.objective === 'SURVEY_SYSTEMS') {
    return `${charter.systemsSurveyed}/${charter.targetSystemCount} sys · ${charter.hopsTaken}/${maxHops} hops`;
  }
  if (charter.objective === 'SCAN_LOCAL_BODIES') return `${charter.bodiesScanned} scanned`;
  return `${charter.hopsTaken}/${maxHops} hops`;
}

function charterProgressLabel(
  charter: AutoPylotCharterState | null,
  maxHops: number
): string | null {
  if (charter === null) return null;
  return `${AUTOPYLOT_OBJECTIVE_LABELS[charter.objective]} · ${charterCountsLabel(charter, maxHops)}`;
}

/**
 * The status view of AutoPylot (the drawer's status panel and the HUD row's source), or null
 * when no script has been activated in this run (or the run has ended).
 */
export function pybotPillViewFromSlice(pybot: PyBotSlice): PyBotPillView | null {
  if (pybot.mode === 'ENDED') return null;
  if (pybot.mode === 'IDLE' && pybot.scriptId === '') return null;
  const scriptName = pybot.scriptName || 'AutoPylot';
  const status = readScriptStatusFromMemory(pybot.memory);
  const orders = readOrdersFromMemory(pybot.memory);
  const progress = charterProgressLabel(status.charter, orders.maxHops);

  switch (pybot.mode) {
    case 'IDLE':
      return {
        badge: 'IDLE',
        tone: 'neutral',
        scriptName,
        progress,
        detail:
          status.statusReason ?? `${formatWholeNumber(pybot.counters.commandsSent)} commands sent`,
        action: null,
      };
    case 'ACTIVE':
      return {
        badge: status.holding ? 'HOLDING' : 'RUNNING',
        tone: status.holding ? 'paused' : 'active',
        scriptName,
        progress,
        detail:
          status.statusReason ??
          `Runs: ${formatWholeNumber(pybot.counters.runs)} · Cmds: ${formatWholeNumber(pybot.counters.commandsSent)}`,
        action: { control: 'pause', label: 'Pause' },
      };
    case 'PAUSED':
      if (status.completed) {
        return {
          badge: 'COMPLETED',
          tone: 'completed',
          scriptName,
          progress,
          detail: status.statusReason ?? 'Charter complete',
          action: null,
        };
      }
      return {
        badge: 'PAUSED',
        tone: 'paused',
        scriptName,
        progress,
        detail: status.statusReason ?? 'Paused — tap Resume to continue',
        action: { control: 'resume', label: 'Resume' },
      };
    case 'FAULT':
      return {
        badge: 'FAULT',
        tone: 'fault',
        scriptName,
        progress,
        detail: pybot.fault
          ? `${pybot.fault.kind} L${pybot.fault.line}: ${pybot.fault.message}`
          : 'Script faulted',
        action: { control: 'resume', label: 'Resume' },
      };
  }
}

/** Rows for StarBot's `autopylot status` reply card. */
export function pybotStatusRows(state: Readonly<GameState>): readonly CopilotCardRow[] {
  const { pybot } = state;
  const status = readScriptStatusFromMemory(pybot.memory);
  const orders = readOrdersFromMemory(pybot.memory);
  const effectiveStatus = status.completed
    ? 'Completed'
    : status.holding && pybot.mode === 'ACTIVE'
      ? 'Holding'
      : pybotModeLabel(pybot.mode);
  const rows: CopilotCardRow[] = [
    { label: 'Status', value: effectiveStatus },
    { label: 'Script', value: pybot.scriptName || 'none' },
  ];
  if (status.charter !== null) {
    rows.push({
      label: 'Charter',
      value: charterProgressLabel(status.charter, orders.maxHops) ?? 'Survey systems',
    });
  }
  if (status.statusReason !== null) {
    rows.push({ label: 'Activity', value: status.statusReason });
  }
  rows.push(
    {
      label: 'Orders',
      value: `Reserve ${orders.minEnergyReserve} EN · Max ${orders.maxHops} hops · Auto d100`,
    },
    { label: 'Runs', value: formatWholeNumber(pybot.counters.runs) },
    { label: 'Commands', value: formatWholeNumber(pybot.counters.commandsSent) },
    { label: 'Memory keys', value: formatWholeNumber(Object.keys(pybot.memory).length) }
  );
  if (pybot.fault) {
    rows.push({
      label: 'Fault',
      value: `${pybot.fault.kind} (line ${pybot.fault.line}): ${pybot.fault.message}`,
    });
  }
  return rows;
}
