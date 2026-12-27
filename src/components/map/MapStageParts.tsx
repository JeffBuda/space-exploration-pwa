import type { ReactNode } from 'react';
import { ShipStatusCard } from '@/components/map/ShipStatusCard';
import { RouteItinerary } from '@/components/map/RouteItinerary';
import { RoutePeek } from '@/components/map/RoutePeek';
import type { RouteSummary, StarNode } from '@/engine/mapTypes';
import { badgeKindsOf, type MapBadges } from '@/lib/mapBadges';
import type { RouteSheetView } from '@/lib/routeSheetView';
import type { ShipStatusView } from '@/lib/shipStatus';

function RouteErrorBanner({ children }: { children: ReactNode }) {
  return (
    <div className="mx-2 mt-1 rounded-lg border border-[hsl(var(--color-danger-border))] bg-[hsl(var(--color-danger-bg))] px-3 py-2 text-xs text-[hsl(var(--color-danger))]">
      {children}
    </div>
  );
}

interface RouteFooterProps {
  /** Desktop course controls, live in every phase. */
  courseDock?: ReactNode;
  routeSheet?: RouteSheetView | null;
  summary?: RouteSummary;
  anchorNode?: StarNode;
  routeError?: string | null;
  onEngageWarp?: () => void;
  onClearRoute?: () => void;
  onRemoveStopAtIndex?: (legIndex: number) => void;
}

/** Under the map: the last rejected tap's hint and the planned route's one-line peek. */
function RouteFooter(props: RouteFooterProps) {
  const { routeSheet, summary, anchorNode, routeError } = props;
  const itinerary =
    summary && anchorNode && props.onRemoveStopAtIndex ? (
      <RouteItinerary
        legs={summary.legs}
        anchorNode={anchorNode}
        onRemoveStopAtIndex={props.onRemoveStopAtIndex}
      />
    ) : undefined;
  return (
    <div data-testid="map-stage-footer" className="shrink-0">
      {routeError ? <RouteErrorBanner>{routeError}</RouteErrorBanner> : null}
      {routeSheet ? (
        <RoutePeek
          view={routeSheet}
          itinerary={itinerary}
          onEngageWarp={() => props.onEngageWarp?.()}
          onClearRoute={() => props.onClearRoute?.()}
        />
      ) : null}
      {props.courseDock ? <div className="px-2 pb-1">{props.courseDock}</div> : null}
    </div>
  );
}

interface StageFooterProps extends RouteFooterProps {
  desktop: boolean;
  locked: boolean;
}

/** The route footer: held inert by a blocking sheet on a phone, always live on desktop. */
export function StageFooter({ desktop, locked, ...footer }: StageFooterProps) {
  const inert = locked && !desktop;
  return (
    <div inert={inert} className="shrink-0">
      <RouteFooter {...footer} courseDock={desktop ? footer.courseDock : undefined} />
    </div>
  );
}

/**
 * Where the ship is and what it can do, floated over the top left of the desktop map in full. A
 * phone has no such card: its ship button and the selection sheet say the same in fewer pixels.
 */
export function StageStatusCard(props: { status?: ShipStatusView | null; nodeBadges?: MapBadges }) {
  if (!props.status) return null;
  return <ShipStatusCard {...props.status} badgeKinds={badgeKindsOf(props.nodeBadges ?? {})} />;
}
