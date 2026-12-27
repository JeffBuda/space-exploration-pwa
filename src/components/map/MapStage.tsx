import type { ReactNode } from 'react';
import { DesktopMapOverlays } from '@/components/map/DesktopMapOverlays';
import { MapSelectionSheet } from '@/components/map/MapSelectionSheet';
import { StageFooter, StageStatusCard } from '@/components/map/MapStageParts';
import { StarMapCanvas, type StarMapCanvasProps } from '@/components/map/StarMapCanvas';
import type { RouteSummary, StarNode } from '@/engine/mapTypes';
import type { RouteSheetView } from '@/lib/routeSheetView';
import { useMapInspection } from '@/hooks/useMapInspection';
import type { MapSelectionControl } from '@/hooks/useMapSelection';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useStageSelectionTaps } from '@/hooks/useStageSelectionTaps';
import { selectionSystemId } from '@/lib/mapSelection';
import type { SelectionDescriber } from '@/lib/selectionSheetView';
import type { ShipStatusView } from '@/lib/shipStatus';
import { DESKTOP_SHEET_QUERY } from '@/lib/sheetDock';

export type MapStageCanvasProps = Omit<
  StarMapCanvasProps,
  | 'inspectedNodeId'
  | 'onNodeTap'
  | 'onBodyTap'
  | 'onPortTap'
  | 'onBackgroundTap'
  | 'sheet'
  | 'sheetDocked'
>;

export interface MapStageProps extends MapStageCanvasProps {
  /** Desktop: a click on a star charts the course (the engine allows it in every phase). */
  onEditModeNodeTap: (nodeId: string) => void;
  /** What the player picked. Tap selects; the selection sheet's button commits. */
  selection: MapSelectionControl;
  /** What a pick offers; without it the map only pans, zooms and rings the pick. */
  describeSelection?: SelectionDescriber;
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
  /** Where the ship is and what it can do from there, floated over the desktop map. */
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

/** What the pick and the hovered star show: the pick's sheet, and on desktop a read-only preview. */
function useSelectionViews(
  { selection }: MapSelectionControl,
  describe: SelectionDescriber | undefined,
  hoveredNode: StarNode | null,
  desktop: boolean
) {
  const picked = selection && describe ? describe(selection, { preview: false }) : null;
  const preview =
    desktop && hoveredNode && describe
      ? describe({ kind: 'system', systemId: hoveredNode.id }, { preview: true })
      : null;
  return { picked, preview };
}

/**
 * MapStage — the Star Map as the main screen. Every game phase renders its contextual sheet as
 * `children` over it, so the map (zoom, pan) stays mounted underneath.
 *
 * Tap selects, a button commits. A tap on a star, body or port selects it and opens the selection
 * sheet at the bottom of the map, whose one primary button charts, scans or goes there; a tap on
 * empty space clears it. A sheet covering the map or a blocking one holding the ship makes the
 * whole map `inert` on a phone, and the route footer is locked.
 *
 * On desktop nothing is ever inert: a click also charts the course (the engine allows it in every
 * phase), hovering previews a star in a card without picking it, and the ship's status card, the
 * course controls and Show whole chart stay on screen beside the docked sheet.
 */
export function MapStage(props: MapStageProps) {
  const { selection, describeSelection, locked = false, covered = false, children } = props;
  const inspection = useMapInspection(props.nodes);
  const { desktop, mapInert, sheetDocked } = useSheetDock(locked, covered);
  const taps = useStageSelectionTaps({
    control: selection,
    desktop,
    frameSystemId: props.frameSystemId,
    onChartTap: props.onEditModeNodeTap,
  });
  const { picked, preview } = useSelectionViews(
    selection,
    describeSelection,
    inspection.hoveredNode,
    desktop
  );
  const showSheet = !desktop && !mapInert && picked !== null;

  return (
    <div data-testid="map-stage" className="flex h-full min-h-0 flex-col">
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col" inert={mapInert}>
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            <StarMapCanvas
              {...props}
              unifiedInteraction={desktop}
              onNodeHover={desktop ? inspection.setHoveredId : undefined}
              sheetDocked={sheetDocked}
              inspectedNodeId={selectionSystemId(selection.selection)}
              overlay={
                desktop ? (
                  <StageStatusCard status={props.shipStatus} nodeBadges={props.nodeBadges} />
                ) : undefined
              }
              sheet={
                showSheet ? (
                  <MapSelectionSheet view={picked} placement="bottom" onClose={selection.clear} />
                ) : undefined
              }
              {...taps}
            />
            {desktop ? (
              <DesktopMapOverlays preview={preview} pinned={picked} onClose={selection.clear} />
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
