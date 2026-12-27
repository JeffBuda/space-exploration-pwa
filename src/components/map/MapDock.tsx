import { ChevronRight } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { EMPTY_DOCK_MARKER } from '@/lib/sheetDock';
import { showsOrbits, type MapZoomTier } from '@/lib/mapZoomTier';
import { HubDockActions, type HubDockActionsProps } from './HubDockActions';
import { RouteActionDock, type RouteActionDockProps } from './RouteActionDock';

export interface MapDockProps {
  /** Scan System, and the course bar (Set course, Clear, Begin Transit) while the chart holds a course. */
  route: RouteActionDockProps;
  /** The map's zoom tier: the hub's actions appear once the map shows orbits, and the course bar collapses at deep. */
  tier: MapZoomTier;
  /** Back to Spaceport and the delivery cue; omitted away from a hub. */
  hub?: HubDockActionsProps;
  /** The selection sheet over the map holds the screen's one primary (Chart course, Scan, Go to), so Begin Transit steps back. */
  selectionHasAction?: boolean;
  /** Desktop: the Next strip's step as the dock's one primary when nothing else is. */
  suggestion?: { label: string; onPress: () => void };
}

function SuggestedStep({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <ActionButton variant="default" className="w-full xl:self-end" onClick={onPress}>
      {label}
      <ChevronRight aria-hidden className="ml-1 size-4" />
    </ActionButton>
  );
}

/**
 * MapDock — what the player can do from the map at a star system hub: run the course once one is
 * charted, and once zoomed in far enough to see the system's orbits, dock and hand in deliveries.
 * With nothing to offer it renders nothing, and the shell's dock strip folds away. Exactly one
 * primary CTA: the selection sheet's button when it has one, else Scan System, else Begin Transit.
 */
export function MapDock({
  route,
  tier,
  hub,
  selectionHasAction = false,
  suggestion,
}: MapDockProps) {
  const hubActions = hub && showsOrbits(tier) ? hub : undefined;
  const idle = !route.needsScan && !route.hasCourse && !selectionHasAction;
  return (
    <div data-testid="map-dock" {...EMPTY_DOCK_MARKER} className="flex flex-col gap-1">
      {hubActions ? <HubDockActions {...hubActions} /> : null}
      {suggestion && idle ? <SuggestedStep {...suggestion} /> : null}
      <RouteActionDock {...route} engageSecondary={selectionHasAction} compact={tier === 'deep'} />
    </div>
  );
}
