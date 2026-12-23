import { useMemo, useState } from 'react';
import { gameLogToText, PLAIN_LOG_NAMES } from '@/components/layout/drawer/logFormat';
import {
  LOG_CATEGORY_LABELS,
  type LogEntry,
  type LogNames,
} from '@/components/layout/drawer/logTypes';
import { ActionButton } from './ActionButton';
import { GameLogList, type GameLogFilter } from './GameLogList';
import { LogViewer } from './LogViewer';
import { logRowsOf, type LogTransition } from './logRows';

export interface GameLogViewerProps {
  /** Raw engine transitions, oldest first. */
  readonly transitions: readonly LogTransition[];
  readonly names?: LogNames;
  /** Words each row's timestamp. */
  readonly formatTimestamp: (timestampMs: number) => string;
  /** Shows a Copy button that hands the visible lines to the caller (the caller owns the clipboard). */
  readonly onCopy?: (text: string) => void;
  readonly heading?: string | null;
  /** Lets the list fill a flex parent instead of capping its height. */
  readonly fill?: boolean;
}

const FILTER_OPTIONS = [
  { value: 'all', label: 'All types' },
  ...Object.entries(LOG_CATEGORY_LABELS).map(([value, label]) => ({ value, label })),
];

function visibleRows(rows: readonly LogEntry[], filter: GameLogFilter): readonly LogEntry[] {
  return filter === 'all' ? rows : rows.filter((row) => row.category === filter);
}

/** The Comms Log's type filter and game rows over raw engine transitions, for any shell that runs an engine. */
export function GameLogViewer({
  transitions,
  names = PLAIN_LOG_NAMES,
  formatTimestamp,
  onCopy,
  heading,
  fill = false,
}: GameLogViewerProps) {
  const [filter, setFilter] = useState<GameLogFilter>('all');
  const rows = useMemo(() => logRowsOf(transitions, names), [transitions, names]);
  const copyText = gameLogToText(visibleRows(rows, filter), formatTimestamp);
  return (
    <LogViewer
      filter={filter}
      onFilterChange={(next) => {
        setFilter(next as GameLogFilter);
      }}
      options={FILTER_OPTIONS}
      heading={heading}
      className={fill ? 'min-h-0 flex-1' : undefined}
      toolbar={
        onCopy ? (
          <ActionButton
            variant="secondary"
            size="sm"
            disabled={copyText === ''}
            onClick={() => {
              onCopy(copyText);
            }}
          >
            Copy
          </ActionButton>
        ) : null
      }
    >
      <GameLogList
        entries={rows}
        filter={filter}
        formatTimestamp={formatTimestamp}
        maxHeight={fill ? 'max-h-none' : undefined}
        className={fill ? 'min-h-0 flex-1' : undefined}
      />
    </LogViewer>
  );
}
