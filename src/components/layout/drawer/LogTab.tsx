import { useCallback, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { isControlEnabled } from '@/lib/featureFlags';
import { copyTextSyncSafe, logStorage } from '@/lib/logStorage';
import { type LogEntry, formatLogEntry } from './logFormat';

interface LogTabProps {
  logEntries?: LogEntry[];
}

export function LogTab({ logEntries = [] }: LogTabProps) {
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
          {[...logEntries].reverse().map((entry, idx) => (
            <div
              key={`${entry.timestamp}-${idx}`}
              className="rounded-lg border border-border bg-muted/30 p-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-muted-foreground">
                  {new Date(entry.timestamp).toLocaleTimeString()}
                </span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[9px] font-bold uppercase text-secondary-foreground">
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
