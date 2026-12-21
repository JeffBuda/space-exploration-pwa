import { Orbit, Store } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { RouteActionDock, type RouteActionDockProps } from './RouteActionDock';

export interface MapDockProps {
  /** The course controls: Scan System, Set course, Clear, Begin Transit. */
  route: RouteActionDockProps;
  /** Opens the ship's system sheet (orbit view and bodies); the game phase does not change. */
  onInspectSystem?: () => void;
  /** Back to Spaceport (docks the ship); offered only where the system has a port. */
  onOpenSpaceport?: () => void;
}

/**
 * MapDock — what the player can do from the map at a star system hub: look at the system, dock,
 * and run the course. The lateral actions are secondary; the single primary CTA
 * (Scan System, else Begin Transit) belongs to the course controls.
 */
export function MapDock({ route, onInspectSystem, onOpenSpaceport }: MapDockProps) {
  return (
    <div data-testid="map-dock" className="flex flex-col gap-1">
      {onInspectSystem || onOpenSpaceport ? (
        <div className="grid grid-cols-2 gap-1 [&>*:last-child:nth-child(odd)]:col-span-2">
          {onInspectSystem ? (
            <ActionButton variant="secondary" onClick={onInspectSystem}>
              <Orbit className="mr-2 h-4 w-4" /> Inspect System / Orbit
            </ActionButton>
          ) : null}
          {onOpenSpaceport ? (
            <ActionButton variant="secondary" onClick={onOpenSpaceport}>
              <Store className="mr-2 h-4 w-4" /> Back to Spaceport
            </ActionButton>
          ) : null}
        </div>
      ) : null}
      <RouteActionDock {...route} />
    </div>
  );
}
