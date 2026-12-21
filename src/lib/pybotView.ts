/**
 * Pure presentation view models for PyBot: status labels, Star Map pill state,
 * and StarBot status card rows. Mirrors `src/lib/autobotView.ts`.
 */
import type { GameState, PyBotMode, PyBotSlice } from '@/engine/gameStateMachine.types';
import { formatWholeNumber } from './formatNumber';
import type { CopilotCardRow } from './copilotTypes';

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

export type PyBotPillTone = 'neutral' | 'active' | 'paused' | 'fault';

export type PyBotPillControl = 'pause' | 'resume';

export interface PyBotPillAction {
  readonly control: PyBotPillControl;
  readonly label: string;
}

export interface PyBotPillView {
  readonly badge: 'IDLE' | 'RUNNING' | 'PAUSED' | 'FAULT';
  readonly tone: PyBotPillTone;
  readonly scriptName: string;
  readonly detail: string;
  readonly action: PyBotPillAction | null;
}

/**
 * View for the Star Map PyBot status pill, or null when no PyBot script has been
 * activated in this run (or the run has ended).
 */
export function pybotPillView(state: Readonly<GameState>): PyBotPillView | null {
  return pybotPillViewFromSlice(state.pybot);
}

export function pybotPillViewFromSlice(pybot: PyBotSlice): PyBotPillView | null {
  if (pybot.mode === 'ENDED') return null;
  if (pybot.mode === 'IDLE' && pybot.scriptId === '') return null;
  const scriptName = pybot.scriptName || 'PyBot';
  switch (pybot.mode) {
    case 'IDLE':
      return {
        badge: 'IDLE',
        tone: 'neutral',
        scriptName,
        detail: `${formatWholeNumber(pybot.counters.commandsSent)} commands sent`,
        action: null,
      };
    case 'ACTIVE':
      return {
        badge: 'RUNNING',
        tone: 'active',
        scriptName,
        detail: `Runs: ${formatWholeNumber(pybot.counters.runs)} · Cmds: ${formatWholeNumber(pybot.counters.commandsSent)}`,
        action: { control: 'pause', label: 'Pause' },
      };
    case 'PAUSED':
      return {
        badge: 'PAUSED',
        tone: 'paused',
        scriptName,
        detail: 'Paused — tap Resume to continue',
        action: { control: 'resume', label: 'Resume' },
      };
    case 'FAULT':
      return {
        badge: 'FAULT',
        tone: 'fault',
        scriptName,
        detail: pybot.fault
          ? `${pybot.fault.kind} L${pybot.fault.line}: ${pybot.fault.message}`
          : 'Script faulted',
        action: { control: 'resume', label: 'Resume' },
      };
  }
}

/** Rows for StarBot's `pybot status` reply card. */
export function pybotStatusRows(state: Readonly<GameState>): readonly CopilotCardRow[] {
  const { pybot } = state;
  const rows: CopilotCardRow[] = [
    { label: 'Status', value: pybotModeLabel(pybot.mode) },
    { label: 'Script', value: pybot.scriptName || 'none' },
    { label: 'Runs', value: formatWholeNumber(pybot.counters.runs) },
    { label: 'Commands', value: formatWholeNumber(pybot.counters.commandsSent) },
    { label: 'Memory keys', value: formatWholeNumber(Object.keys(pybot.memory).length) },
  ];
  if (pybot.fault) {
    rows.push({
      label: 'Fault',
      value: `${pybot.fault.kind} (line ${pybot.fault.line}): ${pybot.fault.message}`,
    });
  }
  return rows;
}
