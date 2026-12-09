import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge, type StatusTone } from '@/components/elements/StatusBadge';
import type { CodexEntry } from '@/lib/codexView';
import { cn } from '@/lib/utils';

export interface CodexTableProps {
  entries: readonly CodexEntry[];
  zoomed: boolean;
  onToggleZoom: () => void;
  onSelect: (entry: CodexEntry) => void;
}

const TONE: Record<CodexEntry['status'], StatusTone> = {
  discovered: 'success',
  hinted: 'caution',
  unknown: 'neutral',
};

const VARIANT = { discovered: 'default', hinted: 'secondary', unknown: 'outline' } as const;

function cellLabel(entry: CodexEntry): string {
  return `${entry.element.name} (${entry.element.symbol}), ${entry.status}`;
}

/** At rest the table is a glanceable minimap; its cells are not controls. */
function MinimapCell({ entry }: { entry: CodexEntry }) {
  return (
    <StatusBadge
      tone={TONE[entry.status]}
      compact
      aria-label={cellLabel(entry)}
      className="flex aspect-square items-center justify-center p-1 font-mono text-label leading-none"
    >
      {entry.element.symbol}
    </StatusBadge>
  );
}

/** Zoomed, every cell is a 44px touch target that opens its detail. */
function ZoomedCell({
  entry,
  onSelect,
}: {
  entry: CodexEntry;
  onSelect: CodexTableProps['onSelect'];
}) {
  return (
    <ActionButton
      size="icon"
      variant={VARIANT[entry.status]}
      aria-label={cellLabel(entry)}
      className="p-0 font-mono text-label"
      onClick={() => onSelect(entry)}
    >
      {entry.element.symbol}
    </ActionButton>
  );
}

/** The 118-element table: a minimap you zoom (button or double-tap) until cells are tappable. */
export function CodexTable({ entries, zoomed, onToggleZoom, onSelect }: CodexTableProps) {
  return (
    <div className="space-y-1.5">
      <ActionButton variant="outline" size="sm" aria-pressed={zoomed} onClick={onToggleZoom}>
        {zoomed ? 'Zoom out' : 'Zoom in to explore'}
      </ActionButton>
      <div
        data-testid="codex-table"
        className="scrollbar-visible max-h-[320px] overflow-auto overscroll-contain rounded-lg border border-border bg-card p-2"
        onDoubleClick={zoomed ? undefined : onToggleZoom}
      >
        <div
          className={cn(
            'grid gap-1.5',
            zoomed ? 'w-max grid-cols-[repeat(18,44px)]' : 'grid-cols-18'
          )}
        >
          {entries.map((entry) =>
            zoomed ? (
              <ZoomedCell key={entry.element.symbol} entry={entry} onSelect={onSelect} />
            ) : (
              <MinimapCell key={entry.element.symbol} entry={entry} />
            )
          )}
        </div>
      </div>
    </div>
  );
}
