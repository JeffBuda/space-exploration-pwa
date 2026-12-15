import { useState, type ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { SelectField } from '@/components/elements/InputControls';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { useDebugLog } from '@/hooks/useDebugLog';
import { markViewportTrace } from '@/hooks/useViewportDiagnostics';
import { useViewportExperiments } from '@/hooks/useViewportExperiments';
import {
  DEBUG_LOG_FILTER_OPTIONS,
  clearDebugLog,
  debugLogToText,
  filterDebugLog,
  formatDebugTimestamp,
  type DebugLogEntry,
  type DebugLogFilter,
} from '@/lib/debugLog';
import { ConsoleBufferSection } from './ConsoleBufferPanel';
import { CopyTextButton } from './CopyTextButton';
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

/** The category select: All, Render (viewport/keyboard), Voice API, or StarBot lines only. */
function DebugFilterSelect({
  filter,
  onChange,
}: {
  filter: DebugLogFilter;
  onChange: (filter: DebugLogFilter) => void;
}) {
  const handleChange = (next: string): void => {
    const option = DEBUG_LOG_FILTER_OPTIONS.find((candidate) => candidate.value === next);
    if (option) onChange(option.value);
  };
  return (
    <SelectField
      ariaLabel="Filter debug logs by category"
      value={filter}
      onChange={handleChange}
      options={DEBUG_LOG_FILTER_OPTIONS}
    />
  );
}

/**
 * Diagnostic lines, newest first, with the controls a device test run needs.
 * The category select narrows the list AND the copied text (Copy Debug Log copies
 * only the lines matching the selected category), so a pasted report can carry
 * just the Voice API or just the Render trace. Clear empties the whole log.
 */
export function DebugLogPanel({ entries, onMark, onClear, belowFilters }: DebugLogPanelProps) {
  const [filter, setFilter] = useState<DebugLogFilter>('all');
  const visible = filterDebugLog(entries, filter);
  const filterLabel =
    DEBUG_LOG_FILTER_OPTIONS.find((option) => option.value === filter)?.label ?? 'All logs';
  return (
    <div className="space-y-2" data-testid="debug-log">
      <DebugFilterSelect filter={filter} onChange={setFilter} />
      {belowFilters}
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone="neutral" compact>
          {`${String(visible.length)} lines`}
        </StatusBadge>
        <ActionButton variant="outline" size="sm" onClick={onMark}>
          Mark now
        </ActionButton>
        <CopyTextButton
          label="Copy Debug Log"
          getText={() => debugLogToText(visible)}
          disabled={visible.length === 0}
        />
        <ActionButton variant="ghost" size="sm" onClick={onClear}>
          Clear
        </ActionButton>
      </div>
      <p className="text-label text-muted-foreground">
        To trace a keyboard cycle: Clear, open StarBot, type, dismiss the keyboard, drag the app
        into place if it floats, tap Mark now, then Copy Debug Log. Copy includes only the lines
        matching the filter above; the list shows the newest {MAX_RENDERED_DEBUG_ROWS} of them.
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
 * Stack order under the Log tab's type select (which picks Debug first): this section's
 * subtype select, then immediately below it the temporary viewport experiment buttons.
 */
export function DebugLogSection() {
  const entries = useDebugLog();
  const experiments = useViewportExperiments();
  return (
    <div className="space-y-3">
      <DebugLogPanel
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
