import { useState, type ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { useDebugLog } from '@/hooks/useDebugLog';
import { markViewportTrace } from '@/hooks/useViewportDiagnostics';
import { useViewportExperiments } from '@/hooks/useViewportExperiments';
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
import { ExperimentButtons } from './ExperimentButtons';

/** The list shows only the newest lines so a full log never means a thousand rows to lay out. */
export const MAX_RENDERED_DEBUG_ROWS = 200;

export interface DebugLogPanelProps {
  readonly entries: readonly DebugLogEntry[];
  /** Log a labelled snapshot now (e.g. right after dragging the app into place). */
  readonly onMark: () => void;
  readonly onClear: () => void;
  /** Controls rendered immediately below the subtype select (the viewport experiments in the app). */
  readonly belowFilters?: ReactNode;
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
 * Diagnostic lines, newest first, with the controls a device test run needs.
 * The category select narrows the list; copying lives in the Log tab's filter row
 * (Copy Logs), which copies only the lines matching the selected category, so a
 * pasted report can carry just the Voice API or just the Render trace. Clear
 * empties the whole log.
 */
export function DebugLogPanel({
  entries,
  onMark,
  onClear,
  belowFilters,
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
      {belowFilters}
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone="neutral" compact>
          {`${String(visible.length)} lines`}
        </StatusBadge>
        <ActionButton variant="outline" size="sm" onClick={onMark}>
          Mark now
        </ActionButton>
        <ActionButton variant="ghost" size="sm" onClick={onClear}>
          Clear
        </ActionButton>
      </div>
      <p className="text-label text-muted-foreground">
        To trace a keyboard cycle: Clear, open StarBot, type, dismiss the keyboard, drag the app
        into place if it floats, tap Mark now, then Copy Logs. Copy includes only the lines matching
        the filters above; the list shows the newest {MAX_RENDERED_DEBUG_ROWS} of them.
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
 * The Debug log wired to the live store and the viewport trace, with the gap experiments.
 * The subtype filter is owned by the Log tab (rendered beside its type select); the
 * experiment buttons sit at the top of this section body.
 */
export function DebugLogSection(props: {
  readonly filter?: DebugLogFilter;
  readonly onFilterChange?: (filter: DebugLogFilter) => void;
}) {
  const entries = useDebugLog();
  const experiments = useViewportExperiments();
  return (
    <div className="space-y-3">
      <DebugLogPanel
        filter={props.filter}
        onFilterChange={props.onFilterChange}
        entries={entries}
        belowFilters={<ExperimentButtons options={experiments.options} onRun={experiments.run} />}
        onMark={() => {
          markViewportTrace('mark');
        }}
        onClear={() => {
          clearDebugLog();
          markViewportTrace('cleared');
        }}
      />
      <ConsoleBufferSection />
    </div>
  );
}
