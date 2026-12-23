import { useCallback, useState, type ReactNode } from 'react';
import { RouteItinerary } from '@/components/map/RouteItinerary';
import { RoutePeek } from '@/components/map/RoutePeek';
import { StarMapCanvas, type StarMapCanvasProps } from '@/components/map/StarMapCanvas';
import { NodePeek, type NodePeekActions } from '@/components/map/NodePeek';
import type { MapInteractionMode, RouteSummary, StarNode } from '@/engine/mapTypes';
import type { RouteSheetView } from '@/lib/routeSheetView';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { DESKTOP_SHEET_QUERY, SHEET_GUTTER_CLASS } from '@/lib/sheetDock';
import { cn } from '@/lib/utils';

export type MapStageCanvasProps = Omit<
  StarMapCanvasProps,
  | 'mode'
  | 'inspectedNodeId'
  | 'onModeChange'
  | 'onEditModeNodeTap'
  | 'onInfoModeNodeTap'
  | 'onBodyTap'
  | 'onPortTap'
  | 'locked'
  | 'sheetDocked'
  | 'toolbarInfo'
>;

export interface MapStageProps extends MapStageCanvasProps {
  /** Edit Route mode: a tap on another system goes to the route planner. */
  onEditModeNodeTap: (nodeId: string) => void;
  /** Inspect-first: the ship's own system (either mode) opens its orbit sheet. */
  onInspectCurrentSystem?: () => void;
  /** Inspect-first: a body of the ship's own system was tapped at deep zoom. */
  onInspectBody?: (bodyId: string) => void;
  /** Inspect-first: the ship's own Spaceport was tapped at deep zoom. */
  onInspectPort?: () => void;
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
  /** Replaces `canvasOverlay` on desktop: shown in the toolbar beside Edit Route / Inspect. */
  toolbarInfo?: ReactNode;
  /** The mode the stage opens in (default Edit Route). */
  defaultMode?: MapInteractionMode;
  /** A star whose telemetry peek is already open. */
  defaultInspectedId?: string | null;
  /** The phase sheet or other overlay drawn over the whole stage. */
  children?: ReactNode;
}

function RouteErrorBanner({ children }: { children: ReactNode }) {
  return (
    <div className="mx-2 mt-1 rounded-lg border border-[hsl(var(--color-danger-border))] bg-[hsl(var(--color-danger-bg))] px-3 py-2 text-xs text-[hsl(var(--color-danger))]">
      {children}
    </div>
  );
}

interface RouteFooterProps {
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
    </div>
  );
}

/**
 * How a sheet over the map treats it. On phones a sheet covers the map: a locked one holds it inert
 * and a dismissible one hides it. On desktop every sheet docks at the right and the map stays fully
 * live beside it, even while a loop such as mining holds the ship (the route footer stays locked).
 */
function useSheetDock(locked: boolean, covered: boolean, toolbarInfo: ReactNode) {
  const desktop = useMediaQuery(DESKTOP_SHEET_QUERY);
  return {
    inlineInfo: desktop ? toolbarInfo : undefined,
    mapInert: !desktop && (locked || covered),
    modeLocked: locked && !desktop,
    sheetDocked: desktop && (locked || covered),
  };
}

/**
 * MapStage — the Star Map as the main screen. It owns the Edit Route / Inspect mode and the
 * system telemetry peek; every game phase renders its contextual sheet as `children` over it, so
 * the map (zoom, pan, mode) stays mounted underneath. Switching mode never touches the route, an
 * Inspect tap never reaches the route planner, and a tap on the ship's own system opens its orbit
 * sheet instead of editing the route. On a phone, while a sheet covers the map or a blocking one
 * holds the ship, the whole map is `inert`; on desktop it never is. The sheet layer covers the map region only: the route peek
 * under it stays visible and in reach, and a folded sheet's peek bar rests right above it.
 */
export function MapStage(props: MapStageProps) {
  const { onEditModeNodeTap, onInspectCurrentSystem, onInspectBody, onInspectPort } = props;
  const { locked = false, covered = false, nodePeek, canvasOverlay, children } = props;
  const [mode, setMode] = useState<MapInteractionMode>(props.defaultMode ?? 'edit_route');
  const [inspectedId, setInspectedId] = useState<string | null>(props.defaultInspectedId ?? null);
  const inspectedNode = inspectedId ? (props.nodes[inspectedId] ?? null) : null;
  const closePeek = useCallback(() => setInspectedId(null), []);
  const { inlineInfo, mapInert, modeLocked, sheetDocked } = useSheetDock(
    locked,
    covered,
    props.toolbarInfo
  );

  const handleEditTap = useCallback(
    (nodeId: string) => {
      if (nodeId === props.currentLocationId && onInspectCurrentSystem) {
        onInspectCurrentSystem();
        return;
      }
      onEditModeNodeTap(nodeId);
    },
    [props.currentLocationId, onInspectCurrentSystem, onEditModeNodeTap]
  );
  const handleBodyTap = useCallback(
    (systemId: string, bodyId: string) => {
      if (systemId === props.currentLocationId && onInspectBody) onInspectBody(bodyId);
      else setInspectedId(systemId);
    },
    [props.currentLocationId, onInspectBody]
  );
  const handlePortTap = useCallback(
    (systemId: string) => {
      if (systemId === props.currentLocationId && onInspectPort) onInspectPort();
      else setInspectedId(systemId);
    },
    [props.currentLocationId, onInspectPort]
  );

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
              detail={props.detail}
              focusPath={props.focusPath}
              pybot={props.pybot}
              onPyBotAction={props.onPyBotAction}
              mode={mode}
              locked={modeLocked}
              sheetDocked={sheetDocked}
              inspectedNodeId={inspectedId}
              toolbarInfo={inlineInfo}
              onModeChange={setMode}
              onEditModeNodeTap={handleEditTap}
              onInfoModeNodeTap={setInspectedId}
              onBodyTap={handleBodyTap}
              onPortTap={handlePortTap}
            />
            {inlineInfo ? null : canvasOverlay}
          </div>
          {inspectedNode ? (
            <div className={cn('shrink-0 px-2 pt-1', sheetDocked && SHEET_GUTTER_CLASS)}>
              <NodePeek
                node={inspectedNode}
                mode={mode}
                isCurrent={inspectedNode.id === props.currentLocationId}
                actions={nodePeek}
                onClose={closePeek}
              />
            </div>
          ) : null}
        </div>
        {children}
      </div>
      <div inert={locked} className="shrink-0">
        <RouteFooter
          routeSheet={props.routeSheet}
          summary={props.summary}
          anchorNode={props.anchorNode}
          routeError={props.routeError}
          onEngageWarp={props.onEngageWarp}
          onClearRoute={props.onClearRoute}
          onRemoveStopAtIndex={props.onRemoveStopAtIndex}
        />
      </div>
    </div>
  );
}
