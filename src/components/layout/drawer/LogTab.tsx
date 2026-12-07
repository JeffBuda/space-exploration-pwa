import { useCallback, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { isControlEnabled } from '@/lib/featureFlags';
import { copyTextSyncSafe, logStorage } from '@/lib/logStorage';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { type ContractAlertEntry, type LogEntry, formatLogEntry } from './logFormat';

interface LogTabProps {
  logEntries?: LogEntry[];
  /** High-priority CONTRACT_EXPIRED entries, oldest first. */
  contractAlerts?: ContractAlertEntry[];
}

/**
 * Newest entry first. Sorts a copy by timestamp (later list position wins a tie, so the
 * order is stable for entries logged in the same millisecond); the input is never mutated.
 */
function newestFirst<T extends { timestamp: number }>(entries: readonly T[]): T[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => b.entry.timestamp - a.entry.timestamp || b.index - a.index)
    .map(({ entry }) => entry);
}

function ContractAlerts({ alerts }: { alerts: ContractAlertEntry[] }) {
  if (alerts.length === 0) return null;
  return (
    <section aria-label="Contract alerts" className="space-y-1">
      {newestFirst(alerts).map((alert) => (
        <div
          key={alert.id}
          data-testid="contract-alert-entry"
          className="rounded-lg border-2 border-warning bg-warning-bg/50 p-2 text-xs"
        >
          <StatusBadge tone="destructive" compact>
            {alert.kind}
          </StatusBadge>
          <p className="mt-1 font-medium text-foreground">{alert.message}</p>
        </div>
      ))}
    </section>
  );
}

export function LogTab({ logEntries = [], contractAlerts = [] }: LogTabProps) {
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied'>('idle');

  const handleCopyLogs = useCallback((): void => {
    const snapshot = logStorage.getLogSnapshotSync();
    // Use unknown to bypass type conflict between logStorage.LogEntry and formatted LogEntry
    const rawEntries = (
      snapshot as unknown as {
        entries: Array<{
          timestampMs: number;
          fromPhase: string;
          toPhase: string;
          action: { type: string; payload?: Record<string, unknown> } | undefined;
        }>;
      }
    ).entries;
    const formatted = rawEntries.map(formatLogEntry).join('\n');
    copyTextSyncSafe(formatted);
    setCopyFeedback('copied');
    setTimeout(() => setCopyFeedback('idle'), 1500);
  }, []);

  return (
    <div className="space-y-2">
      <ContractAlerts alerts={contractAlerts} />
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-secondary-foreground">Debug Log</p>
        {logEntries.length > 0 && isControlEnabled('log.copy-logs', true) && (
          <ActionButton variant="secondary" size="sm" onClick={handleCopyLogs}>
            {copyFeedback === 'copied' ? 'Copied!' : 'Copy Logs'}
          </ActionButton>
        )}
      </div>
      {logEntries.length === 0 ? (
        <p className="text-sm text-muted-foreground">Log Empty</p>
      ) : (
        <ScrollableList maxHeight="max-h-[300px]" className="space-y-1 pr-1">
          {newestFirst(logEntries).map((entry, idx) => (
            <div
              key={`${entry.timestamp}-${idx}`}
              className="rounded-lg border border-border bg-muted/30 p-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-muted-foreground">
                  {new Date(entry.timestamp).toLocaleTimeString()}
                </span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[9px] font-bold text-secondary-foreground uppercase">
                  {entry.phase}
                </span>
              </div>
              <p className="mt-1 text-foreground">{entry.message}</p>
            </div>
          ))}
        </ScrollableList>
      )}
    </div>
  );
}
