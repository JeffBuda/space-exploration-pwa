import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { SelectField } from '@/components/elements/InputControls';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { useConsoleBuffer } from '@/hooks/useConsoleBuffer';
import {
  clearConsoleBuffer,
  consoleLevelLabel,
  type ConsoleBufferEntry,
  type ConsoleBufferLevel,
} from '@/lib/consoleBuffer';
import {
  consoleBufferToText,
  filterConsoleBuffer,
  type ConsoleBufferFilter,
} from '@/lib/consoleBufferView';
import { formatDebugTimestamp } from '@/lib/debugLog';
import { CopyTextButton } from './CopyTextButton';
import { SECTION_CAPTION } from './sectionCaption';

/** The list shows only the newest entries so a full buffer never means hundreds of rows to lay out. */
export const MAX_RENDERED_CONSOLE_ROWS = 100;

const FILTER_OPTIONS: readonly { value: ConsoleBufferFilter; label: string }[] = [
  { value: 'all', label: 'All console levels' },
  { value: 'error', label: 'Errors only' },
  { value: 'warn', label: 'Warnings and errors' },
  { value: 'info', label: 'Info and above' },
];

const LEVEL_TONES: Record<ConsoleBufferLevel, StatusTone> = {
  error: 'danger',
  unhandled: 'danger',
  warn: 'caution',
  info: 'action',
  log: 'neutral',
  debug: 'neutral',
  trace: 'neutral',
};

export interface ConsoleBufferPanelProps {
  readonly entries: readonly ConsoleBufferEntry[];
  readonly onClear: () => void;
}

function ConsoleRow({ entry }: { entry: ConsoleBufferEntry }) {
  return (
    <div
      data-testid="console-buffer-entry"
      className="rounded-lg border border-border bg-muted/30 p-2 text-label"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-muted-foreground">
          {formatDebugTimestamp(entry.timestampMs)}
        </span>
        <StatusBadge tone={LEVEL_TONES[entry.level]} compact className="h-5 text-label font-bold">
          {consoleLevelLabel(entry.level)}
        </StatusBadge>
      </div>
      <p className="mt-1 font-mono break-words text-foreground">{entry.message}</p>
      {entry.detail !== null ? (
        <details className="mt-1">
          <summary className="min-h-[44px] cursor-pointer font-mono text-muted-foreground">
            stack / detail
          </summary>
          <pre className="overflow-x-auto font-mono break-words whitespace-pre-wrap text-foreground">
            {entry.detail}
          </pre>
        </details>
      ) : null}
    </div>
  );
}

/**
 * The captured browser console and runtime errors, newest first. Copy reads a
 * synchronous snapshot of the rendered entries inside the tap handler (iOS transient
 * activation via `CopyTextButton`) and copies only the level-filtered lines.
 * Rendering never logs.
 */
export function ConsoleBufferPanel({ entries, onClear }: ConsoleBufferPanelProps) {
  const [filter, setFilter] = useState<ConsoleBufferFilter>('all');
  const visible = filterConsoleBuffer(entries, filter);
  const handleFilterChange = (next: string): void => {
    const option = FILTER_OPTIONS.find((candidate) => candidate.value === next);
    if (option) setFilter(option.value);
  };
  return (
    <section aria-label="Console and errors" className="space-y-2">
      <h3 data-ux-critical className={SECTION_CAPTION}>
        Console / Errors
      </h3>
      <SelectField
        ariaLabel="Filter console entries by level"
        value={filter}
        onChange={handleFilterChange}
        options={FILTER_OPTIONS}
      />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone="neutral" compact>
          {`${String(visible.length)} entries`}
        </StatusBadge>
        <CopyTextButton
          label="Copy Console & Errors"
          className="min-h-[44px]"
          disabled={visible.length === 0}
          getText={() => consoleBufferToText(filterConsoleBuffer(entries, filter))}
        />
        <ActionButton
          variant="ghost"
          size="sm"
          className="min-h-[44px]"
          disabled={entries.length === 0}
          onClick={onClear}
        >
          Clear Console
        </ActionButton>
      </div>
      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">No console entries captured yet</p>
      ) : (
        <ScrollableList
          aria-label="Console and error entries"
          maxHeight="max-h-[300px]"
          className="space-y-1 pr-1"
        >
          {visible
            .slice(-MAX_RENDERED_CONSOLE_ROWS)
            .reverse()
            .map((entry) => (
              <ConsoleRow key={entry.id} entry={entry} />
            ))}
        </ScrollableList>
      )}
    </section>
  );
}

/** The Console panel wired to the live capture buffer. */
export function ConsoleBufferSection() {
  const entries = useConsoleBuffer();
  return <ConsoleBufferPanel entries={entries} onClear={clearConsoleBuffer} />;
}
