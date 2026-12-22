import { X } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { SelectField } from '@/components/elements/InputControls';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { useDebugLog } from '@/hooks/useDebugLog';
import type { DebugLogFilter } from '@/lib/debugLog';
import { isControlEnabled } from '@/lib/featureFlags';
import { getPyBotVmLogSnapshot, subscribePyBotVmLog } from '@/lib/pybotVmLog';
import { CopyTextButton } from './CopyTextButton';
import { DebugFilterSelect } from './DebugFilterSelect';
import { LazyDebugLogSection } from './LazyDebugLogSection';
import { PyBotVmLogSection } from './PyBotVmLogPanel';
import { StarbotLogSection } from './StarbotLogPanel';
import { CONTRACT_EXPIRED_LABEL } from '@/lib/contractView';
import { StatusBadge } from '@/components/elements/StatusBadge';
import {
  type ContractAlertEntry,
  type LogEntry,
  type LogFilter,
  LOG_CATEGORY_LABELS,
  filteredLogCopyText,
  formatLogTimestamp,
} from './logFormat';
import type { FinancialAlertNotice, FinancialLedgerEntry } from '@/engine/gameStateMachine.types';
import { FinancialAlerts, FinancialLog } from './FinancialLog';

interface LogTabProps {
  logEntries?: LogEntry[];
  /** High-priority CONTRACT_EXPIRED entries, oldest first. */
  contractAlerts?: ContractAlertEntry[];
  /** Hides one alert from the Log view (UI-only; the game state is untouched). */
  onDismissContractAlert?: (alertId: string) => void;
  /** The unified financial ledger: every credit movement, oldest first. */
  financialLedger?: readonly FinancialLedgerEntry[];
  /** Unacknowledged financial risk notices. */
  financialAlerts?: readonly FinancialAlertNotice[];
  /** Dismisses one financial alert in the engine (it may re-fire after recovery). */
  onDismissFinancialAlert?: (alertId: string) => void;
}

const FILTER_OPTIONS = [
  { value: 'all', label: 'All types' },
  ...Object.entries(LOG_CATEGORY_LABELS).map(([value, label]) => ({ value, label })),
  { value: 'pythonvm', label: 'PythonVM' },
  { value: 'financial', label: 'Financial' },
  { value: 'starbot', label: 'StarBot' },
  { value: 'debug', label: 'Debug' },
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
      <StatusBadge tone="caution" compact>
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
        <StatusBadge tone="neutral" compact className="h-5 text-label font-bold uppercase">
          {LOG_CATEGORY_LABELS[entry.category]}
        </StatusBadge>
      </div>
      <p className="mt-1 font-medium text-foreground">{entry.message}</p>
      <p className="text-label text-muted-foreground">{entry.phase}</p>
    </div>
  );
}

function GameLog({
  entries,
  filter,
}: {
  entries: readonly LogEntry[];
  filter: Exclude<LogFilter, 'debug' | 'financial' | 'starbot' | 'pythonvm'>;
}) {
  const visible = filter === 'all' ? entries : entries.filter((e) => e.category === filter);
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">Log Empty</p>;
  if (visible.length === 0) {
    return <p className="text-sm text-muted-foreground">No entries of this type</p>;
  }
  return (
    <ScrollableList maxHeight="max-h-[300px]" className="space-y-1 pr-1">
      {newestFirst(visible).map((entry, idx) => (
        <LogRow key={`${String(entry.timestamp)}-${String(idx)}`} entry={entry} />
      ))}
    </ScrollableList>
  );
}

interface LogBodyProps {
  filter: LogFilter;
  debugFilter: DebugLogFilter;
  onDebugFilterChange: (filter: DebugLogFilter) => void;
  logEntries: readonly LogEntry[];
  financialLedger: readonly FinancialLedgerEntry[];
}

/** The list under the filter: debug trace, StarBot lines, PythonVM telemetry, financial ledger, or the game log. */
function LogBody({
  filter,
  debugFilter,
  onDebugFilterChange,
  logEntries,
  financialLedger,
}: LogBodyProps) {
  if (filter === 'debug')
    return <LazyDebugLogSection filter={debugFilter} onFilterChange={onDebugFilterChange} />;
  if (filter === 'starbot') return <StarbotLogSection />;
  if (filter === 'pythonvm') return <PyBotVmLogSection />;
  if (filter === 'financial') return <FinancialLog entries={financialLedger} />;
  return <GameLog entries={logEntries} filter={filter} />;
}

export function LogTab({
  logEntries = [],
  contractAlerts = [],
  onDismissContractAlert,
  financialLedger = [],
  financialAlerts = [],
  onDismissFinancialAlert,
}: LogTabProps) {
  const [filter, setFilter] = useState<LogFilter>('all');
  const [debugFilter, setDebugFilter] = useState<DebugLogFilter>('all');
  const debugEntries = useDebugLog();
  const vmEntries = useSyncExternalStore(
    subscribePyBotVmLog,
    getPyBotVmLogSnapshot,
    getPyBotVmLogSnapshot
  );
  const showCopy = isControlEnabled('log.copy-logs', true);
  const copyText = filteredLogCopyText({
    filter,
    debugFilter,
    logEntries,
    financialLedger,
    debugEntries,
    vmEntries,
  });

  return (
    <div className="space-y-2">
      <ContractAlerts alerts={contractAlerts} onDismiss={onDismissContractAlert} />
      <FinancialAlerts alerts={financialAlerts} onDismiss={onDismissFinancialAlert} />
      <p className="text-xs font-medium text-secondary-foreground">Log</p>
      <div className="flex items-center gap-2">
        <SelectField
          ariaLabel="Filter by type"
          value={filter}
          onChange={(next) => setFilter(next as LogFilter)}
          options={FILTER_OPTIONS}
          className="min-w-0 flex-1"
        />
        {filter === 'debug' ? (
          <DebugFilterSelect
            filter={debugFilter}
            onChange={setDebugFilter}
            className="min-w-0 flex-1"
          />
        ) : null}
        {showCopy ? (
          <CopyTextButton
            iconOnly
            label="Copy Logs"
            getText={() => copyText}
            disabled={copyText === ''}
          />
        ) : null}
      </div>
      <LogBody
        filter={filter}
        debugFilter={debugFilter}
        onDebugFilterChange={setDebugFilter}
        logEntries={logEntries}
        financialLedger={financialLedger}
      />
    </div>
  );
}
