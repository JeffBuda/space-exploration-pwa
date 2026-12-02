import { useCallback, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { copyTextSyncSafe, logStorage, type LogEntry, type RuntimeError } from '@/lib/logStorage';

export type DebugCategory = 'ALL' | 'TRANSITIONS' | 'ECONOMY' | 'NAVIGATION';

const FILTER_OPTIONS = [
  { value: 'ALL', label: 'All' },
  { value: 'TRANSITIONS', label: 'Transitions' },
  { value: 'ECONOMY', label: 'Economy' },
  { value: 'NAVIGATION', label: 'Nav' },
];

const ECONOMY_ACTIONS = new Set(['EXECUTE_TRADE']);

const NAVIGATION_ACTIONS = new Set([
  'TICK_TRANSIT',
  'TIME_SKIP_CLICK',
  'ENGAGE_WARP',
  'CANCEL_HOP',
  'PLOT_ROUTE_NODE',
  'CLEAR_ROUTE',
  'TRIGGER_PIRATE_AMBUSH',
  'EVADE_PULSE',
  'PIRATE_BREACH',
  'ACKNOWLEDGE_PIRATE_LOSS',
  'BACK_TO_SYSTEM',
  'TAKE_OFF',
  'ABORT_LANDING',
]);

function isTickAction(actionType: string): boolean {
  return actionType.startsWith('TICK_');
}

function categorize(entry: LogEntry): DebugCategory {
  const actionType = (entry.action as { type?: string } | undefined)?.type ?? '';
  if (ECONOMY_ACTIONS.has(actionType)) return 'ECONOMY';
  if (NAVIGATION_ACTIONS.has(actionType) || isTickAction(actionType)) return 'NAVIGATION';
  return 'TRANSITIONS';
}

function formatTime(timestampMs: number): string {
  return new Date(timestampMs).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

interface DebugTabDebugApi {
  getLogSnapshotSync: () => {
    entries: readonly LogEntry[];
    errors: readonly RuntimeError[];
    initialSnapshot: unknown;
  };
  copyLogs: () => void;
  copyError: () => void;
}

interface DebugTabProps {
  debug?: DebugTabDebugApi;
}

function DebugRow({ entry }: { entry: LogEntry }) {
  const action = entry.action as { type: string };
  const diffKeys = Object.keys(entry.stateDiff).join(', ') || '—';
  return (
    <div className="rounded bg-muted/50 px-2 py-1 text-left">
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="font-mono text-muted-foreground">[{formatTime(entry.timestampMs)}]</span>
        <StatusBadge tone="default" compact>
          {entry.fromPhase} &rarr; {entry.toPhase}
        </StatusBadge>
      </div>
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="font-medium text-foreground">{action.type}</span>
        <span className="text-secondary-foreground/60">{diffKeys}</span>
      </div>
    </div>
  );
}

/**
 * DebugTab — human-readable state-transition log viewer with synchronous
 * iOS-safe Copy Logs / Copy Error buttons and Clear Logs.
 *
 * Reads from the shared `logStorage` mirror (or an injected `debug` api) so
 * clipboard handlers never `await` IndexedDB inside a user tap.
 */
export function DebugTab({ debug }: DebugTabProps = {}) {
  const [filter, setFilter] = useState<DebugCategory>('ALL');
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'logs' | 'error'>('idle');

  const api = debug ?? {
    getLogSnapshotSync: () => logStorage.getLogSnapshotSync(),
    copyLogs: () => logStorageCopyLogs(),
    copyError: () => logStorageCopyError(),
  };
  const snapshot = api.getLogSnapshotSync();
  const entries = snapshot.entries;
  const filtered = entries.filter((entry) => filter === 'ALL' || categorize(entry) === filter);

  const handleCopyLogs = useCallback((): void => {
    api.copyLogs();
    setCopyFeedback('logs');
    setTimeout((): void => setCopyFeedback('idle'), 1500);
  }, [api]);

  const handleCopyError = useCallback((): void => {
    api.copyError();
    setCopyFeedback('error');
    setTimeout((): void => setCopyFeedback('idle'), 1500);
  }, [api]);

  const handleClearLogs = useCallback((): void => {
    logStorage.clearLogs();
  }, []);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-secondary-foreground">Debug Logs</p>
        <InputControls.PillGroup
          value={filter}
          onChange={(value: string) => setFilter(value as DebugCategory)}
          options={FILTER_OPTIONS}
        />
      </div>
      <div className="flex gap-2">
        <ActionButton variant="outline" size="sm" onClick={handleClearLogs}>
          Clear Logs
        </ActionButton>
        <ActionButton variant="secondary" onClick={handleCopyLogs}>
          {copyFeedback === 'logs' ? 'Copied!' : 'Copy Logs'}
        </ActionButton>
        <ActionButton variant="outline" onClick={handleCopyError}>
          {copyFeedback === 'error' ? 'Error Bundle Copied!' : 'Copy Error'}
        </ActionButton>
      </div>
      {copyFeedback === 'logs' ? (
        <p className="text-[10px] text-success">Logs copied to clipboard</p>
      ) : copyFeedback === 'error' ? (
        <p className="text-[10px] text-success">Error bundle copied to clipboard</p>
      ) : null}
      <ScrollableList maxHeight="max-h-[240px]" className="space-y-1 font-mono text-[10px]">
        {filtered.length === 0 ? (
          <div className="py-4 text-center text-muted-foreground">No logs</div>
        ) : (
          filtered.map((entry) => <DebugRow key={entry.seq} entry={entry} />)
        )}
      </ScrollableList>
    </div>
  );
}

function logStorageCopyLogs(): void {
  // Standalone fallback (no debug api): copy the raw snapshot JSON.
  copyTextSyncSafe(JSON.stringify(logStorage.getLogSnapshotSync(), null, 2));
}

function logStorageCopyError(): void {
  const snapshot = logStorage.getLogSnapshotSync();
  const lastError = snapshot.errors[snapshot.errors.length - 1];
  copyTextSyncSafe(
    JSON.stringify({ lastError, trailingEntries: snapshot.entries.slice(-25) }, null, 2)
  );
}
