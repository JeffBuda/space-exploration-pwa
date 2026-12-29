import { FactList } from '@/components/elements/FactList';
import type { SelectionDetailsView } from '@/lib/selectionSheetView';
import { ElementBadges } from './ElementBadges';
import { MapBadgeLines } from './MapBadgeLines';
import { SystemBodyList } from './SystemBodyList';

type BodyDetails = Extract<SelectionDetailsView, { kind: 'body' }>;

/** A body's elements once scanned, or the reason there is nothing to list yet. */
function BodyElements({ elements }: { elements: BodyDetails['elements'] }) {
  if (elements === null) {
    return <p className="text-label text-muted-foreground">Scan to reveal its elements.</p>;
  }
  return <ElementBadges elements={elements} />;
}

/** The expanded half of the selection sheet: a star's facts, bodies and what it carries, or a body's elements. */
export function SelectionDetails({ details }: { details: SelectionDetailsView }) {
  if (details.kind === 'body') return <BodyElements elements={details.elements} />;
  return (
    <>
      <FactList facts={details.facts} />
      <SystemBodyList bodies={details.bodies} />
      <MapBadgeLines badges={details.badges} />
    </>
  );
}
