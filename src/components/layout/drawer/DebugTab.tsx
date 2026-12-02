import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ScrollableList } from '@/components/ui/ScrollableList';

export type DebugCategory = 'ALL' | 'ENGINE' | 'ECONOMY' | 'NAVIGATION';

export interface DebugLogEntry {
  timestamp: number;
  category: Exclude<DebugCategory, 'ALL'>;
  message: string;
}

const FILTER_OPTIONS = [
  { value: 'ALL', label: 'All' },
  { value: 'ENGINE', label: 'Engine' },
  { value: 'ECONOMY', label: 'Economy' },
  { value: 'NAVIGATION', label: 'Nav' },
];

const DEFAULT_LOGS: DebugLogEntry[] = [
  { timestamp: 1, category: 'ENGINE', message: 'Star map initialized (10 systems)' },
  { timestamp: 2, category: 'ECONOMY', message: 'Spaceport prices generated for Sol' },
  { timestamp: 3, category: 'NAVIGATION', message: 'Route plotted: sol → proxima → tauceti' },
];

function DebugRow({ log }: { log: DebugLogEntry }) {
  return (
    <div className="rounded bg-muted/50 px-2 py-1 text-left">
      <span className="mx-1 text-warning">[{log.category}]</span>
      <span>{log.message}</span>
    </div>
  );
}

export interface DebugTabProps {
  logs?: DebugLogEntry[];
  /** Whether the in-memory 'Show WIP Features' toggle is on. Default: false. */
  showWipFeatures: boolean;
  /** Fired when the 'Show WIP Features' toggle is clicked. */
  onToggleShowWipFeatures: () => void;
}

/**
 * DebugTab — filterable developer ring-buffer log viewer.
 * Rightmost drawer tab; ALL / ENGINE / ECONOMY / NAVIGATION filters.
 * Also hosts the session-only 'Show WIP Features' toggle.
 */
export function DebugTab({
  logs = DEFAULT_LOGS,
  showWipFeatures,
  onToggleShowWipFeatures,
}: DebugTabProps) {
  const [filter, setFilter] = useState<DebugCategory>('ALL');
  const filtered = logs.filter((l) => filter === 'ALL' || l.category === filter);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-secondary-foreground">Debug Logs</p>
        <InputControls.PillGroup
          value={filter}
          onChange={(v: string) => setFilter(v as DebugCategory)}
          options={FILTER_OPTIONS}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {showWipFeatures && (
          <>
            <ActionButton variant="outline" size="sm" onClick={() => undefined}>
              Clear Logs{' '}
              <StatusBadge tone="alert" compact className="ml-2">
                WIP
              </StatusBadge>
            </ActionButton>
            <ActionButton variant="outline" size="sm" onClick={() => undefined}>
              Export Logs{' '}
              <StatusBadge tone="alert" compact className="ml-2">
                WIP
              </StatusBadge>
            </ActionButton>
          </>
        )}
        <InputControls.ToggleSwitch
          checked={showWipFeatures}
          onChange={onToggleShowWipFeatures}
          label="Show WIP Features"
          switchClassName="min-h-[44px]"
          ariaChecked={showWipFeatures}
        />
      </div>
      <p className="text-[10px] text-muted-foreground">
        Default: Verified features only (in-memory session toggle)
      </p>
      <ScrollableList maxHeight="max-h-[240px]" className="space-y-1 font-mono text-[10px]">
        {filtered.length === 0 ? (
          <div className="py-4 text-center text-muted-foreground">No logs</div>
        ) : (
          filtered.map((log) => <DebugRow key={`${log.timestamp}-${log.category}`} log={log} />)
        )}
      </ScrollableList>
    </div>
  );
}
