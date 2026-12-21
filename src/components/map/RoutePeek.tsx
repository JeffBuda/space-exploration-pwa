import { useState, type ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { RouteSheet } from '@/components/elements/RouteSheet';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { formatWholeNumber } from '@/lib/formatNumber';
import type { RouteSheetView } from '@/lib/routeSheetView';

export interface RoutePeekProps {
  view: RouteSheetView;
  /** The stop list, with a Remove button per stop. */
  itinerary?: ReactNode;
  onEngageWarp: () => void;
  onClearRoute: () => void;
}

/** A one-line route summary under the map that opens the route sheet. */
export function RoutePeek({ view, itinerary, onEngageWarp, onClearRoute }: RoutePeekProps) {
  const [open, setOpen] = useState(false);
  const closeThen = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return (
    <div className="px-4 py-2 xl:px-2 xl:py-1">
      <ActionButton
        variant="outline"
        className="w-full justify-between"
        onClick={() => setOpen(true)}
      >
        <span className="truncate">{`Route to ${view.destination} · ${formatWholeNumber(view.energyCost)} EN`}</span>
        <StatusBadge compact tone={view.safety.tone}>
          {view.safety.label}
        </StatusBadge>
      </ActionButton>
      <RouteSheet
        open={open}
        onOpenChange={setOpen}
        view={view}
        onEngage={closeThen(onEngageWarp)}
        onClear={closeThen(onClearRoute)}
      >
        {itinerary}
      </RouteSheet>
    </div>
  );
}
