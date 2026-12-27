import { FactList } from '@/components/elements/FactList';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { SelectionDetailsView } from '@/lib/selectionSheetView';
import { MapBadgeLines } from './MapBadgeLines';

type BodyDetails = Extract<SelectionDetailsView, { kind: 'body' }>;

function BodyDetailsView({ details }: { details: BodyDetails }) {
  if (!details.scanned) {
    return <p className="text-label text-muted-foreground">Scan to reveal its elements.</p>;
  }
  if (details.elements.length === 0) {
    return <p className="text-label text-muted-foreground">No minable elements detected.</p>;
  }
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="text-label text-muted-foreground">Resources:</span>
      {details.elements.map(({ symbol, name }) => (
        <StatusBadge key={symbol} tone="neutral" compact title={name}>
          {symbol}
        </StatusBadge>
      ))}
    </div>
  );
}

/** The expanded sheet's body: a star's facts and what it carries, or a body's elements. */
export function SelectionDetails({ details }: { details: SelectionDetailsView }) {
  if (details.kind === 'body') return <BodyDetailsView details={details} />;
  return (
    <div className="space-y-2">
      <FactList facts={details.facts} ariaLabel="System facts" />
      <MapBadgeLines badges={details.badges} />
    </div>
  );
}
