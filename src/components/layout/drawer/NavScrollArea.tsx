import { useCallback, useState } from 'react';
import { RouteTab } from '@/components/drawer/RouteTab';
import { SystemInfoPeekCard } from '@/components/drawer/SystemInfoPeekCard';
import { StarMapCanvas } from '@/components/map/StarMapCanvas';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import type { MapNodeTag } from '@/lib/mapNodeTags';
import type { StarMapDetail } from '@/lib/mapDetail';
import type { AutobotPillView } from '@/lib/autobotView';
import type { ProbeLaunchView, ProbeMarkerView } from '@/lib/probeView';
import type {
  ActiveTransitVisual,
  MapInteractionMode,
  RouteSummary,
  StarNode,
} from '@/engine/mapTypes';
import { showsNavPart, type NavSection, type NavTabConfig } from './navTabModel';

export interface NavMapFields {
  onEditModeNodeTap?: (nodeId: string) => void;
  piratedEdgeIds?: readonly string[];
  nodeTags?: Readonly<Record<string, MapNodeTag>>;
  mapDetail?: StarMapDetail;
  probeMarkers?: readonly ProbeMarkerView[];
  activeTransit?: ActiveTransitVisual | null;
  autobot?: AutobotPillView | null;
  onAutobotAction?: (control: AutobotPillView['action']['control']) => void;
}

interface NavMapProps extends NavMapFields {
  config: NavTabConfig;
  mode: MapInteractionMode;
  onModeChange: (mode: MapInteractionMode) => void;
  inspectedId: string | null;
  inspectedNode: StarNode | null;
  onInspectNode: (nodeId: string) => void;
  onCloseInspectedNode: () => void;
}

/** The star map, with the telemetry of a node tapped in info mode beneath it. */
function NavMap({
  config,
  mode,
  onModeChange,
  inspectedId,
  inspectedNode,
  onInspectNode,
  onCloseInspectedNode,
  onEditModeNodeTap,
  piratedEdgeIds,
  nodeTags,
  mapDetail,
  probeMarkers,
  activeTransit,
  autobot,
  onAutobotAction,
}: NavMapProps) {
  const handleEditTap = useCallback((id: string) => onEditModeNodeTap?.(id), [onEditModeNodeTap]);
  return (
    <>
      <div className="h-[55dvh] min-h-[180px] shrink-0 border-b border-border xl:h-auto xl:flex-1">
        <StarMapCanvas
          nodes={config.nodes}
          edges={config.edges}
          piratedEdgeIds={piratedEdgeIds}
          nodeTags={nodeTags}
          detail={mapDetail}
          currentLocationId={config.currentLocationId}
          routeAnchorId={config.routeAnchorId}
          activeRoute={config.activeRoute}
          mode={mode}
          inspectedNodeId={inspectedId}
          probeMarkers={probeMarkers}
          activeTransit={activeTransit}
          autobot={autobot}
          onAutobotAction={onAutobotAction}
          onModeChange={onModeChange}
          onEditModeNodeTap={handleEditTap}
          onInfoModeNodeTap={onInspectNode}
        />
      </div>
      {inspectedNode ? (
        <div className="px-4 pt-3 xl:px-2 xl:pt-1.5">
          <SystemInfoPeekCard node={inspectedNode} mode={mode} onClose={onCloseInspectedNode} />
        </div>
      ) : null}
    </>
  );
}

interface NavScrollAreaProps extends NavMapFields {
  section: NavSection;
  config: NavTabConfig;
  summary: RouteSummary;
  anchorNode: StarNode;
  anchorIsDestination: boolean;
  isCurrentSystemScanned?: boolean;
  onRemoveStopAtIndex?: (idx: number) => void;
  probeLaunch?: ProbeLaunchView;
}

/** Scrollable region of the Nav tab: the map, the hop list and the probe launcher, as chosen. */
export function NavScrollArea({
  section,
  summary,
  anchorNode,
  anchorIsDestination,
  isCurrentSystemScanned,
  onRemoveStopAtIndex,
  probeLaunch,
  ...mapFields
}: NavScrollAreaProps) {
  const { config } = mapFields;
  const [mode, setMode] = useState<MapInteractionMode>('edit_route');
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const inspectedNode = inspectedId ? (config.nodes[inspectedId] ?? null) : null;
  const closeInspected = useCallback(() => setInspectedId(null), []);
  return (
    <div
      data-testid="nav-scroll-area"
      className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
    >
      {showsNavPart(section, 'map') ? (
        <NavMap
          {...mapFields}
          mode={mode}
          onModeChange={setMode}
          inspectedId={inspectedId}
          inspectedNode={inspectedNode}
          onInspectNode={setInspectedId}
          onCloseInspectedNode={closeInspected}
        />
      ) : null}
      {showsNavPart(section, 'route') ? (
        <RouteTab
          anchorNode={anchorNode}
          anchorIsDestination={anchorIsDestination}
          summary={summary}
          currentEnergy={config.currentEnergy}
          routeError={null}
          onRemoveStopAtIndex={(idx) => {
            onRemoveStopAtIndex?.(idx);
            closeInspected();
          }}
          isCurrentSystemScanned={isCurrentSystemScanned}
        />
      ) : null}
      {showsNavPart(section, 'probe') ? (
        <div className="px-4 pt-4 pb-4 xl:shrink-0 xl:px-2 xl:pt-2 xl:pb-1.5">
          {probeLaunch ? <ProbeLaunchPanel {...probeLaunch} /> : null}
        </div>
      ) : null}
    </div>
  );
}
