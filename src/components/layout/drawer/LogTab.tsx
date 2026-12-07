import { X } from 'lucide-react';
import { useCallback, useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { DropdownAndMenu } from '@/components/elements/DropdownAndMenu';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { isControlEnabled } from '@/lib/featureFlags';
import { copyTextSyncSafe } from '@/lib/logStorage';
import { CONTRACT_EXPIRED_LABEL } from '@/lib/contractView';
import { StatusBadge } from '@/components/elements/StatusBadge';
import {
  type ContractAlertEntry,
  type LogCategory,
  type LogEntry,
  LOG_CATEGORY_LABELS,
  formatLogTimestamp,
} from './logFormat';

interface LogTabProps {
  logEntries?: LogEntry[];
  /** High-priority CONTRACT_EXPIRED entries, oldest first. */
  contractAlerts?: ContractAlertEntry[];
  /** Hides one alert from the Log view (UI-only; the game state is untouched). */
  onDismissContractAlert?: (alertId: string) => void;
}

type LogFilter = LogCategory | 'all';

const FILTER_OPTIONS = [
  { value: 'all', label: 'All types' },
  ...Object.entries(LOG_CATEGORY_LABELS).map(([value, label]) => ({ value, label })),
];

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

interface ContractAlertsProps {
  alerts: ContractAlertEntry[];
  onDismiss?: (alertId: string) => void;
}

function ContractAlertCard({
  alert,
  onDismiss,
}: { alert: ContractAlertEntry } & Pick<ContractAlertsProps, 'onDismiss'>) {
  return (
    <div
      data-testid="contract-alert-entry"
      className="relative rounded-lg border-2 border-warning bg-warning-bg/50 p-2 pr-12 text-xs"
    >
      <StatusBadge tone="alert" compact>
        {CONTRACT_EXPIRED_LABEL}
      </StatusBadge>
      <p className="mt-1 font-medium text-foreground">{alert.message}</p>
      <ActionButton
        variant="ghost"
        iconOnly
        className="absolute top-0 right-0 h-11 w-11"
        aria-label="Dismiss contract alert"
        onClick={() => onDismiss?.(alert.id)}
      >
        <X className="h-4 w-4" />
      </ActionButton>
    </div>
  );
}

function ContractAlerts({ alerts, onDismiss }: ContractAlertsProps) {
  if (alerts.length === 0) return null;
  return (
    <section aria-label="Contract alerts" className="space-y-1">
      {newestFirst(alerts).map((alert) => (
        <ContractAlertCard key={alert.id} alert={alert} onDismiss={onDismiss} />
      ))}
    </section>
  );
}

function LogRow({ entry }: { entry: LogEntry }) {
  return (
    <div
      data-testid="log-entry"
      className="rounded-lg border border-border bg-muted/30 p-2 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-muted-foreground">
          {formatLogTimestamp(entry.timestamp)}
        </span>
        <StatusBadge tone="secondary" compact className="h-5 text-[9px] font-bold uppercase">
          {LOG_CATEGORY_LABELS[entry.category]}
        </StatusBadge>
      </div>
      <p className="mt-1 font-medium text-foreground">{entry.message}</p>
      <p className="text-[10px] text-muted-foreground">{entry.phase}</p>
    </div>
  );
}

function toClipboardText(entries: readonly LogEntry[]): string {
  return entries
    .map(
      (e) =>
        `${formatLogTimestamp(e.timestamp)} [${LOG_CATEGORY_LABELS[e.category]}] ${e.message} (${e.phase})`
    )
    .join('\n');
}

function CopyLogsButton({ entries }: { entries: readonly LogEntry[] }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = useCallback((): void => {
    copyTextSyncSafe(toClipboardText(entries));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [entries]);
  return (
    <ActionButton variant="secondary" size="sm" onClick={handleCopy}>
      {copied ? 'Copied!' : 'Copy Logs'}
    </ActionButton>
  );
}

export function LogTab({
  logEntries = [],
  contractAlerts = [],
  onDismissContractAlert,
}: LogTabProps) {
  const [filter, setFilter] = useState<LogFilter>('all');
  const visible = filter === 'all' ? logEntries : logEntries.filter((e) => e.category === filter);

  return (
    <div className="space-y-2">
      <ContractAlerts alerts={contractAlerts} onDismiss={onDismissContractAlert} />
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-secondary-foreground">Log</p>
        {logEntries.length > 0 && isControlEnabled('log.copy-logs', true) && (
          <CopyLogsButton entries={logEntries} />
        )}
      </div>
      {logEntries.length > 0 && (
        <DropdownAndMenu
          value={filter}
          onSelect={(next) => setFilter(next as LogFilter)}
          placeholder="Filter by type"
          options={FILTER_OPTIONS}
          menuItems={[]}
        />
      )}
      {logEntries.length === 0 ? (
        <p className="text-sm text-muted-foreground">Log Empty</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">No entries of this type</p>
      ) : (
        <ScrollableList maxHeight="max-h-[300px]" className="space-y-1 pr-1">
          {newestFirst(visible).map((entry, idx) => (
            <LogRow key={`${entry.timestamp}-${idx}`} entry={entry} />
          ))}
        </ScrollableList>
      )}
    </div>
  );
}
