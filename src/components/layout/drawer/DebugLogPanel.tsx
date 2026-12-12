import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { useDebugLog } from '@/hooks/useDebugLog';
import { markViewportTrace } from '@/hooks/useViewportDiagnostics';
import { useViewportExperiments } from '@/hooks/useViewportExperiments';
import {
  clearDebugLog,
  debugLogToText,
  formatDebugTimestamp,
  type DebugLogEntry,
} from '@/lib/debugLog';
import { CopyTextButton } from './CopyTextButton';
import { ExperimentButtons } from './ExperimentButtons';

/** The list shows only the newest lines so a full log never means a thousand rows to lay out. */
export const MAX_RENDERED_DEBUG_ROWS = 200;

export interface DebugLogPanelProps {
  readonly entries: readonly DebugLogEntry[];
  /** Log a labelled snapshot now (e.g. right after dragging the app into place). */
  readonly onMark: () => void;
  readonly onClear: () => void;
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

/** Diagnostic lines, newest first, with the controls a device test run needs. */
export function DebugLogPanel({ entries, onMark, onClear }: DebugLogPanelProps) {
  return (
    <div className="space-y-2" data-testid="debug-log">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone="neutral" compact>
          {`${String(entries.length)} lines`}
        </StatusBadge>
        <ActionButton variant="outline" size="sm" onClick={onMark}>
          Mark now
        </ActionButton>
        <CopyTextButton
          label="Copy Debug Log"
          getText={() => debugLogToText(entries)}
          disabled={entries.length === 0}
        />
        <ActionButton variant="ghost" size="sm" onClick={onClear}>
          Clear
        </ActionButton>
      </div>
      <p className="text-label text-muted-foreground">
        To trace a keyboard cycle: Clear, open StarBot, type, dismiss the keyboard, drag the app
        into place if it floats, tap Mark now, then Copy Debug Log. Copy always includes every line;
        the list below shows the newest {MAX_RENDERED_DEBUG_ROWS}.
      </p>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">No debug lines yet</p>
      ) : (
        <ScrollableList
          aria-label="Debug log lines"
          maxHeight="max-h-[300px]"
          className="space-y-1 pr-1"
        >
          {entries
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

/** The Debug log wired to the live store and the viewport trace, with the gap experiments. */
export function DebugLogSection() {
  const entries = useDebugLog();
  const experiments = useViewportExperiments();
  return (
    <div className="space-y-3">
      <ExperimentButtons options={experiments.options} onRun={experiments.run} />
      <DebugLogPanel
        entries={entries}
        onMark={() => {
          markViewportTrace('mark');
        }}
        onClear={() => {
          clearDebugLog();
          markViewportTrace('cleared');
        }}
      />
    </div>
  );
}
