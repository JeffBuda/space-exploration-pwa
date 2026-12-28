import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { useDebugLog } from '@/hooks/useDebugLog';
import {
  DEBUG_LOG_FILTER_OPTIONS,
  clearDebugLog,
  filterDebugLog,
  formatDebugTimestamp,
  type DebugLogEntry,
  type DebugLogFilter,
} from '@/lib/debugLog';
import { ConsoleBufferSection } from './ConsoleBufferPanel';
import { DebugFilterSelect } from './DebugFilterSelect';

/** The list shows only the newest lines so a full log never means a thousand rows to lay out. */
export const MAX_RENDERED_DEBUG_ROWS = 200;

export interface DebugLogPanelProps {
  readonly entries: readonly DebugLogEntry[];
  readonly onClear: () => void;
  /**
   * Controlled subtype filter: when set, the Log tab owns the select (side by side with
   * the type select) and this panel renders no select of its own.
   */
  readonly filter?: DebugLogFilter;
  readonly onFilterChange?: (filter: DebugLogFilter) => void;
}

function DebugRow({ entry }: { entry: DebugLogEntry }) {
  return (
    <div
      data-testid="debug-log-entry"
      className="rounded-lg border border-border bg-muted/30 p-2 text-label"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-muted-foreground">
          {formatDebugTimestamp(entry.timestampMs)}
        </span>
        <StatusBadge tone="neutral" compact className="h-5 text-label font-bold">
          {entry.label}
        </StatusBadge>
      </div>
      <p className="mt-1 font-mono break-words text-foreground">{entry.text}</p>
    </div>
  );
}

/**
 * Diagnostic lines, newest first. The category select narrows the list; copying lives in the
 * Log tab's filter row (Copy Logs), which copies only the lines matching the selected category,
 * so a pasted report can carry just the Voice API or StarBot lines. Clear empties the whole log.
 */
export function DebugLogPanel({
  entries,
  onClear,
  filter: controlledFilter,
  onFilterChange,
}: DebugLogPanelProps) {
  const [internalFilter, setInternalFilter] = useState<DebugLogFilter>('all');
  const filter = controlledFilter ?? internalFilter;
  const setFilter = onFilterChange ?? setInternalFilter;
  const visible = filterDebugLog(entries, filter);
  const filterLabel =
    DEBUG_LOG_FILTER_OPTIONS.find((option) => option.value === filter)?.label ?? 'All logs';
  return (
    <div className="space-y-2" data-testid="debug-log">
      {controlledFilter === undefined ? (
        <DebugFilterSelect filter={filter} onChange={setFilter} />
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone="neutral" compact>
          {`${String(visible.length)} lines`}
        </StatusBadge>
        <ActionButton variant="ghost" size="sm" onClick={onClear}>
          Clear
        </ActionButton>
      </div>
      <p className="text-label text-muted-foreground">
        Copy Logs includes only the lines matching the filters above (All logs also adds the console
        and errors below); the list shows the newest {MAX_RENDERED_DEBUG_ROWS} of them.
      </p>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">No debug lines yet</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">No {filterLabel} lines yet</p>
      ) : (
        <ScrollableList
          aria-label="Debug log lines"
          maxHeight="max-h-[300px]"
          className="space-y-1 pr-1"
        >
          {visible
            .slice(-MAX_RENDERED_DEBUG_ROWS)
            .reverse()
            .map((entry) => (
              <DebugRow key={entry.id} entry={entry} />
            ))}
        </ScrollableList>
      )}
    </div>
  );
}

/**
 * The Debug log wired to the live store. The subtype filter is owned by the Log tab (rendered
 * beside its type select).
 */
export function DebugLogSection(props: {
  readonly filter?: DebugLogFilter;
  readonly onFilterChange?: (filter: DebugLogFilter) => void;
}) {
  const entries = useDebugLog();
  return (
    <div className="space-y-3">
      <DebugLogPanel
        filter={props.filter}
        onFilterChange={props.onFilterChange}
        entries={entries}
        onClear={clearDebugLog}
      />
      <ConsoleBufferSection />
    </div>
  );
}
