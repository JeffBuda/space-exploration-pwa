import { useMemo, useState, type ReactNode } from 'react';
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

/** A filter the caller adds after the game's types, with its own body and its own Copy text. */
export interface GameLogExtraFilter {
  readonly value: string;
  readonly label: string;
  /** Shown instead of the game rows while this filter is chosen. */
  readonly content: ReactNode;
  /** What Copy hands to the caller while this filter is chosen. */
  readonly copyText: string;
}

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
  /** Filters after the game's own, for logs the engine does not write, such as the PythonVM trace. */
  readonly extraFilters?: readonly GameLogExtraFilter[];
}

const FILTER_OPTIONS = [
  { value: 'all', label: 'All types' },
  ...Object.entries(LOG_CATEGORY_LABELS).map(([value, label]) => ({ value, label })),
];

const NO_EXTRA_FILTERS: readonly GameLogExtraFilter[] = [];

function visibleRows(rows: readonly LogEntry[], filter: GameLogFilter): readonly LogEntry[] {
  return filter === 'all' ? rows : rows.filter((row) => row.category === filter);
}

function isGameFilter(value: string): value is GameLogFilter {
  return value === 'all' || value in LOG_CATEGORY_LABELS;
}

function CopyButton({ text, onCopy }: { text: string; onCopy?: (text: string) => void }) {
  if (!onCopy) return null;
  return (
    <ActionButton
      variant="secondary"
      size="sm"
      disabled={text === ''}
      onClick={() => {
        onCopy(text);
      }}
    >
      Copy
    </ActionButton>
  );
}

/** The Comms Log's type filter and game rows over raw engine transitions, for any shell that runs an engine. */
export function GameLogViewer({
  transitions,
  names = PLAIN_LOG_NAMES,
  formatTimestamp,
  onCopy,
  heading,
  fill = false,
  extraFilters = NO_EXTRA_FILTERS,
}: GameLogViewerProps) {
  const [filter, setFilter] = useState('all');
  const rows = useMemo(() => logRowsOf(transitions, names), [transitions, names]);
  const extra = extraFilters.find((candidate) => candidate.value === filter);
  const gameFilter = isGameFilter(filter) ? filter : 'all';
  const gameText = gameLogToText(visibleRows(rows, gameFilter), formatTimestamp);
  const options = [
    ...FILTER_OPTIONS,
    ...extraFilters.map(({ value, label }) => ({ value, label })),
  ];
  return (
    <LogViewer
      filter={filter}
      onFilterChange={setFilter}
      options={options}
      heading={heading}
      className={fill ? 'min-h-0 flex-1' : undefined}
      toolbar={<CopyButton text={extra ? extra.copyText : gameText} onCopy={onCopy} />}
    >
      {extra ? (
        extra.content
      ) : (
        <GameLogList
          entries={rows}
          filter={gameFilter}
          formatTimestamp={formatTimestamp}
          maxHeight={fill ? 'max-h-none' : undefined}
          className={fill ? 'min-h-0 flex-1' : undefined}
        />
      )}
    </LogViewer>
  );
}
