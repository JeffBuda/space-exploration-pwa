/** Turns the app's own logs into the plain lines the debug shell shows. Pure: the host reads the logs and passes them in. */
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { formatDebugTimestamp, debugEntryCategory, type DebugLogEntry } from './debugLog';
import type {
  DebugHostData,
  DeviceInfo,
  HostActionLine,
  HostLogLine,
  LastChange,
  SnapshotInfo,
} from './debugShell/hostTypes';
import type { LogEntry } from './logStorage';

const MAX_DETAIL_CHARS = 80;

export interface HostSources {
  readonly appVersion: string;
  readonly device: DeviceInfo | null;
  readonly debugLog: readonly DebugLogEntry[];
  readonly actionLog: readonly LogEntry[];
  readonly snapshots: readonly SnapshotInfo[];
  readonly lastChange: LastChange | null;
}

function typeOf(action: unknown): string {
  if (typeof action !== 'object' || action === null || !('type' in action)) return 'unknown';
  return typeof action.type === 'string' ? action.type : 'unknown';
}

function detailOf(action: unknown): string {
  if (typeof action !== 'object' || action === null || !('payload' in action)) return '';
  const payload: unknown = action.payload;
  const text = payload === undefined ? '' : JSON.stringify(payload);
  return text.length > MAX_DETAIL_CHARS ? `${text.slice(0, MAX_DETAIL_CHARS)}…` : text;
}

const actionLine = (entry: LogEntry): HostActionLine => ({
  seq: entry.seq,
  at: formatDebugTimestamp(entry.timestampMs),
  type: typeOf(entry.action),
  detail: detailOf(entry.action),
  phases: entry.fromPhase === entry.toPhase ? entry.toPhase : `${entry.fromPhase}>${entry.toPhase}`,
});

const logLine = (entry: DebugLogEntry): HostLogLine => ({
  id: entry.id,
  at: formatDebugTimestamp(entry.timestampMs),
  label: entry.label,
  category: debugEntryCategory(entry),
  text: entry.text,
});

export function buildDebugHost(sources: HostSources): DebugHostData {
  return {
    appVersion: sources.appVersion,
    device: sources.device,
    log: sources.debugLog.map((entry) => logLine(entry)),
    actions: sources.actionLog.map((entry) => actionLine(entry)),
    snapshots: sources.snapshots,
    lastChange: sources.lastChange,
  };
}

/** What a chat line changed: the state before, the state after, and the actions it dispatched. */
export function changeOf(
  line: string,
  before: GameState,
  after: GameState,
  actions: readonly GameAction[]
): LastChange {
  return { line, before, after, actions: actions.map((action) => action.type) };
}
