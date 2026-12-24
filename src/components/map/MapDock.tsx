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
}

/**
 * MapDock — what the player can do from the map at a star system hub: run the course always, and
 * once zoomed in far enough to see the system's orbits, dock, launch probes, hand in deliveries and
 * scan or go to a picked body. Exactly one primary CTA: the picked body's, else Scan System, else
 * Begin Transit.
 */
export function MapDock({ route, tier, hub }: MapDockProps) {
  const hubActions = hub && showsOrbits(tier) ? hub : undefined;
  return (
    <div data-testid="map-dock" className="flex flex-col gap-1">
      {hubActions ? <HubDockActions {...hubActions} /> : null}
      <RouteActionDock {...route} engageSecondary={hubActions?.selectedBody !== undefined} />
    </div>
  );
}
