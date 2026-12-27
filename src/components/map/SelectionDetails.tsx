import { FactList } from '@/components/elements/FactList';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { SelectionDetailsView } from '@/lib/selectionSheetView';
import { MapBadgeLines } from './MapBadgeLines';

type BodyDetails = Extract<SelectionDetailsView, { kind: 'body' }>;

/** A body's elements once scanned, or the reason there is nothing to list yet. */
function BodyElements({ elements }: { elements: BodyDetails['elements'] }) {
  if (elements === null) {
    return <p className="text-label text-muted-foreground">Scan to reveal its elements.</p>;
  }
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

/** The expanded half of the selection sheet: a star's facts and what it carries, or a body's elements. */
export function SelectionDetails({ details }: { details: SelectionDetailsView }) {
  if (details.kind === 'body') return <BodyElements elements={details.elements} />;
  return (
    <>
      <FactList facts={details.facts} />
      <MapBadgeLines badges={details.badges} />
    </>
  );
}
