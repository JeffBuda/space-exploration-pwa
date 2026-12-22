import type { Diagnostic } from '@/pybot/check/diagnostic';
import type { PlannedAction } from '@/pybot/host/plannedAction';
import type { JsonObject, PyBotFault } from '@/pybot/runner';
import type { DebugEvent, DebugFrame, DebugPause, ProbeLogLine } from '@/pybot/vm/debugTypes';
import type { Usage } from '@/pybot/vm/run';

export type DebugRunStatus = 'paused' | 'completed' | 'fault' | 'check-error';

export interface DebugRunResult {
  readonly status: DebugRunStatus;
  readonly pause: DebugPause | null;
  readonly selectedFrameIndex: number;
  readonly memoryAfter: JsonObject;
  readonly usage: Usage | null;
  readonly consoleLines: readonly string[];
  readonly debugEvents: readonly DebugEvent[];
  readonly logs: readonly ProbeLogLine[];
  readonly commandText: string;
  readonly plannedActions: readonly PlannedAction[];
  readonly fault: PyBotFault | null;
  readonly diagnostics: readonly Diagnostic[];
  readonly breakpointsSkipped: number;
}

export interface DebugStepOptions {
  readonly stepCount: number;
  readonly skipBreakpoints?: number;
  readonly fromBreakpoint?: boolean;
}

export interface DebugStepOverOptions extends DebugStepOptions {
  readonly depth: number;
}

export const EMPTY_DEBUG_RESULT: DebugRunResult = Object.freeze({
  status: 'completed',
  pause: null,
  selectedFrameIndex: 0,
  memoryAfter: Object.freeze({}),
  usage: null,
  consoleLines: Object.freeze([]),
  debugEvents: Object.freeze([]),
  logs: Object.freeze([]),
  commandText: '',
  plannedActions: Object.freeze([]),
  fault: null,
  diagnostics: Object.freeze([]),
  breakpointsSkipped: 0,
});

export const countBreakpointEvents = (events: readonly DebugEvent[]): number =>
  events.filter((event) => event.kind === 'breakpoint').length;

export function activeDebugFrame(session: DebugRunResult | null): DebugFrame | null {
  if (session?.status !== 'paused' || session.pause === null) return null;
  const { frames } = session.pause;
  if (frames.length === 0) return null;
  const clamped = Math.max(0, Math.min(session.selectedFrameIndex, frames.length - 1));
  return frames[clamped] ?? null;
}

export function activeDebugLine(session: DebugRunResult | null): number | null {
  const frame = activeDebugFrame(session);
  if (frame !== null) return frame.line;
  return session?.status === 'paused' && session.pause !== null ? session.pause.line : null;
}
