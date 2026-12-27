import type { ReactNode } from 'react';
import { DesktopMapOverlays } from '@/components/map/DesktopMapOverlays';
import { StageFooter } from '@/components/map/MapStageParts';
import { StarMapCanvas, type StarMapCanvasProps } from '@/components/map/StarMapCanvas';
import { useStageCanvas, type StageDockSlot } from '@/components/map/useStageCanvas';
import type { RouteSummary, StarNode } from '@/engine/mapTypes';
import type { RouteSheetView } from '@/lib/routeSheetView';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import type { MapSelectionControl } from '@/lib/mapSelection';
import type { ShipStatusView } from '@/lib/shipStatus';
import { DESKTOP_SHEET_QUERY } from '@/lib/sheetDock';
import type { DescribeSelection } from '@/lib/stageSelection';

export type MapStageCanvasProps = Omit<
  StarMapCanvasProps,
  | 'inspectedNodeId'
  | 'selectedBodyId'
  | 'onNodeTap'
  | 'onChartNode'
  | 'onNodeHover'
  | 'revealOnSelect'
  | 'unifiedInteraction'
  | 'sheet'
  | 'overlay'
  | 'dock'
  | 'onBodyTap'
  | 'onPortTap'
  | 'onBackgroundTap'
  | 'sheetDocked'
>;

export interface MapStageProps extends MapStageCanvasProps {
  /** Mount point and builder for the hub's tier-dependent actions. */
  dock?: StageDockSlot;
  /** Desktop: a click on a star charts the course to it. A phone's sheet button commits the same way. */
  onEditModeNodeTap: (nodeId: string) => void;
  /** What the player tapped and has not yet acted on; the sheet describes it. */
  selection: MapSelectionControl;
  /** The sheet's content for a selection: its name, its one button and its details. */
  describeSelection: DescribeSelection;
  /** The planned route's peek and its stop list; null/omitted when nothing is planned. */
  routeSheet?: RouteSheetView | null;
  summary?: RouteSummary;
  anchorNode?: StarNode;
  routeError?: string | null;
  onEngageWarp?: () => void;
  onClearRoute?: () => void;
  onRemoveStopAtIndex?: (legIndex: number) => void;
  /** A blocking sheet holds the ship: on a phone the map is inert; the route footer is always locked. */
  locked?: boolean;
  /** A dismissible sheet is open over the map. On phones it covers the map (inert); on desktop it docks at the right and the map stays live. */
  covered?: boolean;
  /** Where the ship is and what it can do from there, floated over the map (desktop only). */
  shipStatus?: ShipStatusView | null;
  /** Desktop: the course controls under the map for phases that have no dock of their own. */
  courseDock?: ReactNode;
  /** The phase sheet or other overlay drawn over the whole stage. */
  children?: ReactNode;
}

/**
 * How a sheet over the map treats it. On phones a sheet covers the map: a locked one holds it inert
 * and a dismissible one hides it. On desktop every sheet docks at the right and the map stays fully
 * live beside it, even while a loop such as mining holds the ship (the route footer stays locked).
 */
function useSheetDock(locked: boolean, covered: boolean) {
  const desktop = useMediaQuery(DESKTOP_SHEET_QUERY);
  return {
    desktop,
    mapInert: !desktop && (locked || covered),
    sheetDocked: desktop && (locked || covered),
  };
}

/**
 * MapStage — the Star Map as the main screen. Every game phase renders its contextual sheet as
 * `children` over it, so the map (zoom, pan) stays mounted underneath.
 *
 * A tap on a star, a body or a Spaceport selects it and opens the selection sheet at the map's
 * bottom edge; the sheet's one button commits (chart, scan, go to). A sheet covering the map or a
 * blocking one holding the ship makes the whole map `inert`, and the route footer is locked.
 *
 * On desktop nothing is ever inert: a click also charts the course (the engine allows it in every
 * phase), hovering previews a star in a card without charting it, and the ship's status card, the
 * course controls and Show whole chart stay on screen beside the docked sheet.
 */
export function MapStage(props: MapStageProps) {
  const { locked = false, covered = false, children } = props;
  const { desktop, mapInert, sheetDocked } = useSheetDock(locked, covered);
  const { views, canvas } = useStageCanvas({
    control: props.selection,
    describeSelection: props.describeSelection,
    dock: props.dock,
    frameSystemId: props.frameSystemId,
    shipStatus: props.shipStatus,
    nodeBadges: props.nodeBadges,
    onChartStar: props.onEditModeNodeTap,
    desktop,
    mapInert,
  });

  return (
    <div data-testid="map-stage" className="flex h-full min-h-0 flex-col">
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col" inert={mapInert}>
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            <StarMapCanvas
              nodes={props.nodes}
              edges={props.edges}
              currentLocationId={props.currentLocationId}
              routeAnchorId={props.routeAnchorId}
              activeRoute={props.activeRoute}
              activeTransit={props.activeTransit}
              transitReadout={props.transitReadout}
              piratedEdgeIds={props.piratedEdgeIds}
              probeMarkers={props.probeMarkers}
              nodeTags={props.nodeTags}
              nodeBadges={props.nodeBadges}
              detail={props.detail}
              focusPath={props.focusPath}
              autopylotFollowing={props.autopylotFollowing}
              frameSystemId={props.frameSystemId}
              sheetDocked={sheetDocked}
              {...canvas}
            />
            {desktop ? (
              <DesktopMapOverlays
                hovered={views.hovered}
                pinned={views.pinned}
                onClose={props.selection.clear}
              />
            ) : null}
          </div>
        </div>
        {children}
      </div>
      <StageFooter
        desktop={desktop}
        locked={locked}
        courseDock={props.courseDock}
        routeSheet={props.routeSheet}
        summary={props.summary}
        anchorNode={props.anchorNode}
        routeError={props.routeError}
        onEngageWarp={props.onEngageWarp}
        onClearRoute={props.onClearRoute}
        onRemoveStopAtIndex={props.onRemoveStopAtIndex}
      />
    </div>
  );
}
