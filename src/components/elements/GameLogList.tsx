import { ScrollableList } from '@/components/ui/ScrollableList';
import {
  LOG_CATEGORY_LABELS,
  type LogCategory,
  type LogEntry,
} from '@/components/layout/drawer/logTypes';
import { cn } from '@/lib/utils';
import { newestFirst } from './logRows';
import { StatusBadge } from './StatusBadge';

export type GameLogFilter = LogCategory | 'all';

export interface GameLogListProps {
  readonly entries: readonly LogEntry[];
  readonly filter: GameLogFilter;
  /** Only the rows about this subcategory, such as one probe's name; omit to show all rows. */
  readonly subcategory?: string;
  /** Words a row's timestamp; the caller owns the clock, so the list stays free of `Date`. */
  readonly formatTimestamp: (timestampMs: number) => string;
  /** Tailwind max-height class; omit when the parent sizes the list. */
  readonly maxHeight?: string;
  readonly className?: string;
}

function LogRow({
  entry,
  formatTimestamp,
}: {
  entry: LogEntry;
  formatTimestamp: GameLogListProps['formatTimestamp'];
}) {
  return (
    <div
      data-testid="log-entry"
      className="rounded-lg border border-border bg-muted/30 p-2 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-muted-foreground">{formatTimestamp(entry.timestamp)}</span>
        <StatusBadge tone="neutral" compact className="h-5 text-label font-bold uppercase">
          {LOG_CATEGORY_LABELS[entry.category]}
        </StatusBadge>
      </div>
      <p className="mt-1 font-medium text-foreground">{entry.message}</p>
      <p className="text-label text-muted-foreground">{entry.phase}</p>
    </div>
  );
}

/** The game log rows for one category filter, newest first. */
export function GameLogList({
  entries,
  filter,
  subcategory,
  formatTimestamp,
  maxHeight = 'max-h-[300px]',
  className,
}: GameLogListProps) {
  const inCategory = filter === 'all' ? entries : entries.filter((e) => e.category === filter);
  const visible =
    subcategory === undefined
      ? inCategory
      : inCategory.filter((e) => e.subcategories?.includes(subcategory));
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">Log Empty</p>;
  if (visible.length === 0) {
    return <p className="text-sm text-muted-foreground">No entries of this type</p>;
  }
  return (
    <ScrollableList maxHeight={maxHeight} className={cn('space-y-1 pr-1', className)}>
      {newestFirst(visible).map((entry, idx) => (
        <LogRow
          key={`${String(entry.timestamp)}-${String(idx)}`}
          entry={entry}
          formatTimestamp={formatTimestamp}
        />
      ))}
    </ScrollableList>
  );
}
