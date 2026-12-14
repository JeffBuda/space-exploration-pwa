import { SystemInfoPeekCard } from '@/components/drawer/RouteTab';
import { StarMapCanvas } from '@/components/map/StarMapCanvas';
import type { RouteNodeAnnotation, RouteTotalsAnnotation } from '@/components/map/StarNodeLayer';
import type { ProbeMarkerView } from '@/lib/probeView';
import type {
  ActiveTransitVisual,
  MapInteractionMode,
  RouteEdge,
  StarNode,
} from '@/engine/mapTypes';

export interface NavChartPanelProps {
  nodes: Record<string, StarNode>;
  edges: readonly RouteEdge[];
  currentLocationId: string;
  activeRoute: readonly string[];
  annotations: Readonly<Record<string, RouteNodeAnnotation>>;
  totals: RouteTotalsAnnotation | null;
  mode: MapInteractionMode;
  onModeChange: (mode: MapInteractionMode) => void;
  inspectedNode: StarNode | null;
  onCloseInspectedNode: () => void;
  onEditModeNodeTap: (nodeId: string) => void;
  onInfoModeNodeTap: (nodeId: string) => void;
  probeMarkers?: readonly ProbeMarkerView[];
  activeTransit?: ActiveTransitVisual | null;
}

/**
 * Chart sub-tab: the full-height star map under an optional System Info peek card.
 * The map flexes to the panel height but keeps a usable floor, letting the panel
 * scroll in short openings (half-height drawer, small phones).
 */
export function NavChartPanel(props: NavChartPanelProps) {
  return (
    <div
      data-testid="nav-scroll-area"
      className="scrollbar-visible min-h-0 flex-1 overflow-y-auto overscroll-contain"
    >
      <div className="flex min-h-full flex-col">
        {props.inspectedNode ? (
          <div className="shrink-0 px-4 pt-2 xl:px-2 xl:pt-1.5">
            <SystemInfoPeekCard
              node={props.inspectedNode}
              mode={props.mode}
              onClose={props.onCloseInspectedNode}
            />
          </div>
        ) : null}
        <div className="min-h-[240px] flex-1 basis-0 xl:min-h-[180px]">
          <StarMapCanvas
            nodes={props.nodes}
            edges={[...props.edges]}
            currentLocationId={props.currentLocationId}
            activeRoute={[...props.activeRoute]}
            mode={props.mode}
            inspectedNodeId={props.inspectedNode?.id ?? null}
            probeMarkers={props.probeMarkers}
            activeTransit={props.activeTransit}
            routeAnnotations={props.annotations}
            routeTotals={props.totals}
            onModeChange={props.onModeChange}
            onEditModeNodeTap={props.onEditModeNodeTap}
            onInfoModeNodeTap={props.onInfoModeNodeTap}
          />
        </div>
      </div>
    </div>
  );
}
