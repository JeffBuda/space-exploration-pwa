import { StatusBadge } from '@/components/elements/StatusBadge';
import type { SelectionElements } from '@/lib/selectionSheetView';

/** The elements a scanned body can yield, one chip per symbol; "None detected" on a barren body. */
export function ElementBadges({ elements }: { elements: SelectionElements }) {
  return (
    <div className="flex flex-wrap items-center gap-1 text-label text-muted-foreground">
      <span>Resources:</span>
      {elements.length === 0 ? <span>None detected</span> : null}
      {elements.map(({ symbol, name }) => (
        <StatusBadge key={symbol} tone="neutral" compact className="h-5 px-1.5" title={name}>
          {symbol}
        </StatusBadge>
      ))}
    </div>
  );
}
