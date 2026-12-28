import { X } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { GameLogList } from '@/components/elements/GameLogList';
import { newestFirst } from '@/components/elements/logRows';
import { LogViewer } from '@/components/elements/LogViewer';
import { useConsoleBuffer } from '@/hooks/useConsoleBuffer';
import { useDebugLog } from '@/hooks/useDebugLog';
import type { DebugLogFilter } from '@/lib/debugLog';
import { isControlEnabled } from '@/lib/featureFlags';
import { getPyBotVmLogSnapshot, subscribePyBotVmLog } from '@/lib/pybotVmLog';
import { CopyTextButton } from './CopyTextButton';
import { DebugFilterSelect } from './DebugFilterSelect';
import { LazyDebugLogSection } from './LazyDebugLogSection';
import { probeSubcategoriesOf } from './logProbe';
import { ALL_PROBES, ProbeFilterSelect } from './ProbeFilterSelect';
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

interface LogBodyProps {
  filter: LogFilter;
  debugFilter: DebugLogFilter;
  onDebugFilterChange: (filter: DebugLogFilter) => void;
  logEntries: readonly LogEntry[];
  financialLedger: readonly FinancialLedgerEntry[];
  /** One probe's name, or undefined for every probe. */
  subcategory?: string;
}

/** The list under the filter: debug trace, StarBot lines, PythonVM telemetry, financial ledger, or the game log. */
function LogBody({
  filter,
  debugFilter,
  onDebugFilterChange,
  logEntries,
  financialLedger,
  subcategory,
}: LogBodyProps) {
  if (filter === 'debug')
    return <LazyDebugLogSection filter={debugFilter} onFilterChange={onDebugFilterChange} />;
  if (filter === 'starbot') return <StarbotLogSection />;
  if (filter === 'pythonvm') return <PyBotVmLogSection />;
  if (filter === 'financial') return <FinancialLog entries={financialLedger} />;
  return (
    <GameLogList
      entries={logEntries}
      filter={filter}
      subcategory={subcategory}
      formatTimestamp={formatLogTimestamp}
    />
  );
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
  const [probeFilter, setProbeFilter] = useState(ALL_PROBES);
  const debugEntries = useDebugLog();
  const consoleEntries = useConsoleBuffer();
  const vmEntries = useSyncExternalStore(
    subscribePyBotVmLog,
    getPyBotVmLogSnapshot,
    getPyBotVmLogSnapshot
  );
  const showCopy = isControlEnabled('log.copy-logs', true);
  const subcategory = filter === 'probe' && probeFilter !== ALL_PROBES ? probeFilter : undefined;
  const copyText = filteredLogCopyText({
    subcategory,
    filter,
    debugFilter,
    logEntries,
    financialLedger,
    debugEntries,
    consoleEntries,
    vmEntries,
  });

  return (
    <div className="space-y-2">
      <ContractAlerts alerts={contractAlerts} onDismiss={onDismissContractAlert} />
      <FinancialAlerts alerts={financialAlerts} onDismiss={onDismissFinancialAlert} />
      <LogViewer
        filter={filter}
        onFilterChange={(next) => {
          setFilter(next as LogFilter);
        }}
        options={FILTER_OPTIONS}
        toolbar={
          <>
            {filter === 'debug' ? (
              <DebugFilterSelect
                filter={debugFilter}
                onChange={setDebugFilter}
                className="min-w-0 flex-1"
              />
            ) : null}
            {filter === 'probe' ? (
              <ProbeFilterSelect
                names={probeSubcategoriesOf(logEntries)}
                value={probeFilter}
                onChange={setProbeFilter}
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
          </>
        }
      >
        <LogBody
          filter={filter}
          debugFilter={debugFilter}
          onDebugFilterChange={setDebugFilter}
          logEntries={logEntries}
          financialLedger={financialLedger}
          subcategory={subcategory}
        />
      </LogViewer>
    </div>
  );
}
