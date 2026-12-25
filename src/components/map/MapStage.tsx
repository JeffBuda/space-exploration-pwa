import { useCallback, useState, type ReactNode } from 'react';
import { DesktopMapOverlays } from '@/components/map/DesktopMapOverlays';
import { PhoneNodePeek, StageFooter, StageStatusCard } from '@/components/map/MapStageParts';
import { StarMapCanvas, type StarMapCanvasProps } from '@/components/map/StarMapCanvas';
import type { NodePeekActions } from '@/components/map/NodePeek';
import type { MapInteractionMode, RouteSummary, StarNode } from '@/engine/mapTypes';
import type { RouteSheetView } from '@/lib/routeSheetView';
import { useMapInspection } from '@/hooks/useMapInspection';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import type { ShipStatusView } from '@/lib/shipStatus';
import { DESKTOP_SHEET_QUERY } from '@/lib/sheetDock';

export type MapStageCanvasProps = Omit<
  StarMapCanvasProps,
  | 'mode'
  | 'inspectedNodeId'
  | 'onModeChange'
  | 'onEditModeNodeTap'
  | 'onInfoModeNodeTap'
  | 'onBodyTap'
  | 'onPortTap'
  | 'onBackgroundTap'
  | 'locked'
  | 'sheetDocked'
  | 'toolbarInfo'
>;

export interface MapStageProps extends MapStageCanvasProps {
  /** Edit mode: a tap on another system goes to the route planner. */
  onEditModeNodeTap: (nodeId: string) => void;
  /** Inspect-first: a body of the ship's own system was picked (null clears the pick). */
  onSelectBody?: (bodyId: string | null) => void;
  /** The planned route's peek and its stop list; null/omitted when nothing is planned. */
  routeSheet?: RouteSheetView | null;
  summary?: RouteSummary;
  anchorNode?: StarNode;
  routeError?: string | null;
  onEngageWarp?: () => void;
  onClearRoute?: () => void;
  onRemoveStopAtIndex?: (legIndex: number) => void;
  /** Frontier action of the telemetry peek: scan the ship's own system. */
  nodePeek?: NodePeekActions;
  /** A blocking sheet holds the ship: on a phone the map is inert; the route footer is always locked. */
  locked?: boolean;
  /** A dismissible sheet is open over the map. On phones it covers the map (inert); on desktop it docks at the right and the map stays live. */
  covered?: boolean;
  /** Floats over the bottom of the map itself, above the route peek (the in-transit countdown). */
  canvasOverlay?: ReactNode;
  /** Replaces `canvasOverlay` on desktop: shown in the toolbar beside Edit / View. */
  toolbarInfo?: ReactNode;
  /** Where the ship is and what it can do from there, floated over the map (a line on a phone). */
  shipStatus?: ShipStatusView | null;
  /** Desktop: the course controls under the map for phases that have no dock of their own. */
  courseDock?: ReactNode;
  /** The mode the stage opens in (default Edit). */
  defaultMode?: MapInteractionMode;
  /** A star whose telemetry peek is already open. */
  defaultInspectedId?: string | null;
  /** The phase sheet or other overlay drawn over the whole stage. */
  children?: ReactNode;
}

/**
 * How a sheet over the map treats it. On phones a sheet covers the map: a locked one holds it inert
 * and a dismissible one hides it. On desktop every sheet docks at the right and the map stays fully
 * live beside it, even while a loop such as mining holds the ship (the route footer stays locked).
 */
function useSheetDock(locked: boolean, covered: boolean, toolbarInfo: ReactNode) {
  const desktop = useMediaQuery(DESKTOP_SHEET_QUERY);
  return {
    desktop,
    inlineInfo: desktop ? toolbarInfo : undefined,
    mapInert: !desktop && (locked || covered),
    modeLocked: locked && !desktop,
    sheetDocked: desktop && (locked || covered),
  };
}

/**
 * MapStage — the Star Map as the main screen. Every game phase renders its contextual sheet as
 * `children` over it, so the map (zoom, pan) stays mounted underneath.
 *
 * On a phone it has an Edit / View mode and an inline telemetry peek; a sheet covering the map or
 * a blocking one holding the ship makes the whole map `inert`, and the route footer is locked.
 *
 * On desktop there is one interaction and nothing is ever inert: a click charts the course (the
 * engine allows it in every phase) and pins the star's telemetry, hovering previews a star
 * without charting it, and the ship's status card, the course controls and Show whole chart stay
 * on screen beside the docked sheet. A tap on the ship's own system zooms to its orbits.
 */
export function MapStage(props: MapStageProps) {
  const { onEditModeNodeTap, onSelectBody } = props;
  const { locked = false, covered = false, nodePeek, canvasOverlay, children } = props;
  const [mode, setMode] = useState<MapInteractionMode>(props.defaultMode ?? 'edit_route');
  const inspection = useMapInspection(props.nodes, props.defaultInspectedId);
  const { inspectedId, setInspectedId, closePeek, inspectedNode } = inspection;
  const { desktop, inlineInfo, mapInert, modeLocked, sheetDocked } = useSheetDock(
    locked,
    covered,
    props.toolbarInfo
  );
  // Desktop has one interaction: a click charts the course and pins the star's telemetry.
  const handleEditTap = useCallback(
    (nodeId: string) => {
      if (desktop) setInspectedId(nodeId);
      onEditModeNodeTap(nodeId);
    },
    [desktop, setInspectedId, onEditModeNodeTap]
  );

  const handleBodyTap = useCallback(
    (systemId: string, bodyId: string) => {
      if (systemId === props.currentLocationId && onSelectBody) onSelectBody(bodyId);
      else setInspectedId(systemId);
    },
    [props.currentLocationId, onSelectBody, setInspectedId]
  );
  const handleBackgroundTap = useCallback(() => onSelectBody?.(null), [onSelectBody]);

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
              piratedEdgeIds={props.piratedEdgeIds}
              probeMarkers={props.probeMarkers}
              nodeTags={props.nodeTags}
              nodeBadges={props.nodeBadges}
              detail={props.detail}
              focusPath={props.focusPath}
              autopylotFollowing={props.autopylotFollowing}
              mode={desktop ? 'edit_route' : mode}
              unifiedInteraction={desktop}
              onNodeHover={desktop ? inspection.setHoveredId : undefined}
              locked={modeLocked}
              sheetDocked={sheetDocked}
              inspectedNodeId={inspectedId}
              toolbarInfo={inlineInfo}
              onModeChange={setMode}
              frameSystemId={props.frameSystemId}
              selectedBodyId={props.selectedBodyId}
              dock={props.dock}
              overlay={
                <StageStatusCard
                  status={props.shipStatus}
                  nodeBadges={props.nodeBadges}
                  desktop={desktop}
                  mapHasOverlay={canvasOverlay !== undefined}
                />
              }
              onEditModeNodeTap={handleEditTap}
              onInfoModeNodeTap={setInspectedId}
              onBodyTap={handleBodyTap}
              onPortTap={setInspectedId}
              onBackgroundTap={handleBackgroundTap}
            />
            {inlineInfo ? null : canvasOverlay}
            {desktop ? (
              <DesktopMapOverlays
                currentLocationId={props.currentLocationId}
                hoveredNode={inspection.hoveredNode}
                pinnedNode={inspectedNode}
                nodePeek={nodePeek}
                nodeBadges={props.nodeBadges}
                onClosePeek={closePeek}
              />
            ) : null}
          </div>
          <PhoneNodePeek
            node={inspectedNode}
            desktop={desktop}
            sheetDocked={sheetDocked}
            nodeBadges={props.nodeBadges}
            peek={{
              mode,
              isCurrent: inspectedNode?.id === props.currentLocationId,
              actions: nodePeek,
              onClose: closePeek,
            }}
          />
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
