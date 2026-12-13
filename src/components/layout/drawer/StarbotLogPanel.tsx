import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { useDebugLog } from '@/hooks/useDebugLog';
import {
  clearDebugLogLabel,
  debugLogToText,
  formatDebugTimestamp,
  type DebugLogEntry,
} from '@/lib/debugLog';
import { STARBOT_DEBUG_LABEL } from '@/lib/starbotDebugLog';
import { CopyTextButton } from './CopyTextButton';

/** The list shows only the newest lines, matching the Debug view's bound. */
const MAX_RENDERED_STARBOT_ROWS = 200;

function StarbotRow({ entry }: { entry: DebugLogEntry }) {
  return (
    <div
      data-testid="starbot-log-entry"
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

/** The StarBot subtype of the Debug log: each submitted clause and what it mapped to. */
export function StarbotLogPanel({ entries }: { entries: readonly DebugLogEntry[] }) {
  const visible = entries.slice(-MAX_RENDERED_STARBOT_ROWS).reverse();
  return (
    <div className="space-y-2" data-testid="starbot-log">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone="neutral" compact>
          {`${String(entries.length)} lines`}
        </StatusBadge>
        <CopyTextButton
          label="Copy StarBot Log"
          getText={() => debugLogToText(entries)}
          disabled={entries.length === 0}
        />
        <ActionButton
          variant="ghost"
          size="sm"
          disabled={entries.length === 0}
          onClick={() => clearDebugLogLabel(STARBOT_DEBUG_LABEL)}
        >
          Clear
        </ActionButton>
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">No StarBot lines yet</p>
      ) : (
        <ScrollableList
          aria-label="StarBot log lines"
          maxHeight="max-h-[300px]"
          className="space-y-1 pr-1"
        >
          {visible.map((entry) => (
            <StarbotRow key={entry.id} entry={entry} />
          ))}
        </ScrollableList>
      )}
    </div>
  );
}

/** The StarBot log wired to the live Debug store, filtered to the StarBot subtype. */
export function StarbotLogSection() {
  const entries = useDebugLog();
  const starbotEntries = entries.filter(
    (entry: DebugLogEntry) => entry.label === STARBOT_DEBUG_LABEL
  );
  return <StarbotLogPanel entries={starbotEntries} />;
}
