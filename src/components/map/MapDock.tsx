import { ChevronRight } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { showsOrbits, type MapZoomTier } from '@/lib/mapZoomTier';
import { HubDockActions, type HubDockActionsProps } from './HubDockActions';
import { RouteActionDock, type RouteActionDockProps } from './RouteActionDock';

export interface MapDockProps {
  /** The course controls: Scan System, Set course, Clear, Begin Transit. */
  route: RouteActionDockProps;
  /** The map's zoom tier: the hub's actions appear once the map shows orbits. */
  tier: MapZoomTier;
  /** Back to Spaceport, probes, deliveries and the picked body's CTA; omitted away from a hub. */
  hub?: HubDockActionsProps;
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
 * MapDock — what the player can do from the map at a star system hub: run the course always, and
 * once zoomed in far enough to see the system's orbits, dock, launch probes, hand in deliveries and
 * scan or go to a picked body. Exactly one primary CTA: the picked body's, else Scan System, else
 * Begin Transit.
 */
export function MapDock({ route, tier, hub, suggestion }: MapDockProps) {
  const hubActions = hub && showsOrbits(tier) ? hub : undefined;
  const idle = !route.needsScan && !route.hasCourse && hub?.selectedBody === undefined;
  return (
    <div data-testid="map-dock" className="flex flex-col gap-1">
      {hubActions ? <HubDockActions {...hubActions} /> : null}
      {suggestion && idle ? <SuggestedStep {...suggestion} /> : null}
      <RouteActionDock {...route} engageSecondary={hubActions?.selectedBody !== undefined} />
    </div>
  );
}
