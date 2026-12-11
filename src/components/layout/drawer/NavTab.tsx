import { useCallback, useState } from 'react';
import { RouteTab } from '@/components/drawer/RouteTab';
import { RouteActionDock } from '@/components/drawer/RouteActionDock';
import { StarMapCanvas } from '@/components/map/StarMapCanvas';
import {
  buildSummary,
  resolveStarNode,
  resolveNavConfig,
  type NavTabConfig,
  type NavTabConfigProps,
} from './navTabModel';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import type { MapNodeTag } from '@/lib/mapNodeTags';
import type { LaneIntelView, MapLens } from '@/lib/mapLens';
import type { RouteSheetView } from '@/lib/routeSheetView';
import { RoutePeek } from '@/components/map/RoutePeek';
import type { ProbeLaunchView, ProbeMarkerView } from '@/lib/probeView';
import type {
  ActiveTransitVisual,
  StarNode,
  RouteSummary,
  MapInteractionMode,
} from '@/engine/mapTypes';

interface NavTabProps extends NavTabConfigProps {
  /** Lanes the player knows are pirated; drawn red-dashed on the map. */
  piratedEdgeIds?: readonly string[];
  /** Per-star map tags (★ Codex target, PORT, unscanned). */
  nodeTags?: Readonly<Record<string, MapNodeTag>>;
  /** Per-lane intel for the Risk lens, by edge id. */
  laneIntel?: Readonly<Record<string, LaneIntelView>>;
  /** The planned route's peek sheet content, or null when nothing is planned. */
  routeSheet?: RouteSheetView | null;
  summary?: RouteSummary;
  routeError?: string | null;
  onEditModeNodeTap?: (nodeId: string) => void;
  onSaveCourse?: () => void;
  onClearRoute?: () => void;
  onRemoveStopAtIndex?: (idx: number) => void;
  onEngageWarp?: () => void;
  /** Defaults to true; false hides Begin Transit. */
  warpAvailable?: boolean;
  /** False when the current system has not been scanned yet (shows the Scan System CTA). */
  isCurrentSystemScanned?: boolean;
  onScanSystem?: () => void;
  /** Launch Probe control (hidden when omitted) and the in-flight probe markers. */
  probeLaunch?: ProbeLaunchView;
  probeMarkers?: readonly ProbeMarkerView[];
  /** Ship mid-lane (IN_TRANSIT / PIRATE_ENCOUNTER), or null/omitted when parked. */
  activeTransit?: ActiveTransitVisual | null;
}

function RouteErrorBanner({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="status"
      className="mx-4 mt-2 rounded-lg border border-[hsl(var(--color-danger-border))] bg-[hsl(var(--color-danger-bg))] px-3 py-2 text-xs text-[hsl(var(--color-danger))] xl:mx-2 xl:mt-1 xl:shrink-0 xl:py-1"
    >
      {children}
    </div>
  );
}

interface NavScrollAreaProps {
  config: NavTabConfig;
  summary: RouteSummary;
  anchorNode: StarNode;
  anchorIsDestination: boolean;
  routeError?: string | null;
  isCurrentSystemScanned?: boolean;
  onEditModeNodeTap?: (nodeId: string) => void;
  onRemoveStopAtIndex?: (idx: number) => void;
  probeLaunch?: ProbeLaunchView;
  probeMarkers?: readonly ProbeMarkerView[];
  activeTransit?: ActiveTransitVisual | null;
  piratedEdgeIds?: readonly string[];
  nodeTags?: Readonly<Record<string, MapNodeTag>>;
  laneIntel?: Readonly<Record<string, LaneIntelView>>;
  routeSheet?: RouteSheetView | null;
  onEngageWarp?: () => void;
  onClearRoute?: () => void;
}

/** Scrollable upper region of the Nav tab: star map canvas, then the route planner. */
function NavScrollArea({
  config,
  summary,
  anchorNode,
  anchorIsDestination,
  routeError,
  isCurrentSystemScanned,
  onEditModeNodeTap,
  onRemoveStopAtIndex,
  probeLaunch,
  probeMarkers,
  activeTransit,
  piratedEdgeIds,
  nodeTags,
  laneIntel,
  routeSheet,
  onEngageWarp,
  onClearRoute,
}: NavScrollAreaProps) {
  const [mode, setMode] = useState<MapInteractionMode>('edit_route');
  const [lens, setLens] = useState<MapLens>('route');
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const handleEditTap = useCallback((id: string) => onEditModeNodeTap?.(id), [onEditModeNodeTap]);
  return (
    <div
      data-testid="nav-scroll-area"
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain xl:flex xl:flex-col"
    >
      {/* Desktop: the map absorbs all spare height; the route strip below keeps its natural size. */}
      <div className="h-[55dvh] min-h-[300px] shrink-0 border-b border-border xl:h-auto xl:min-h-[180px] xl:flex-1">
        <StarMapCanvas
          nodes={config.nodes}
          edges={config.edges}
          piratedEdgeIds={piratedEdgeIds}
          nodeTags={nodeTags}
          lens={lens}
          onLensChange={setLens}
          laneIntel={laneIntel}
          currentLocationId={config.currentLocationId}
          routeAnchorId={config.routeAnchorId}
          activeRoute={config.activeRoute}
          mode={mode}
          inspectedNodeId={inspectedId}
          probeMarkers={probeMarkers}
          activeTransit={activeTransit}
          onModeChange={setMode}
          onEditModeNodeTap={handleEditTap}
          onInfoModeNodeTap={setInspectedId}
        />
      </div>
      {routeSheet ? (
        <RoutePeek
          view={routeSheet}
          onEngageWarp={() => onEngageWarp?.()}
          onClearRoute={() => onClearRoute?.()}
        />
      ) : null}
      {routeError ? <RouteErrorBanner>{routeError}</RouteErrorBanner> : null}
      <RouteTab
        anchorNode={anchorNode}
        anchorIsDestination={anchorIsDestination}
        summary={summary}
        currentEnergy={config.currentEnergy}
        mode={mode}
        inspectedNode={inspectedId ? (config.nodes[inspectedId] ?? null) : null}
        routeError={null}
        onRemoveStopAtIndex={(idx) => {
          onRemoveStopAtIndex?.(idx);
          setInspectedId(null);
        }}
        onCloseInspectedNode={() => setInspectedId(null)}
        isCurrentSystemScanned={isCurrentSystemScanned}
      />
      <div className="px-4 pb-4 xl:shrink-0 xl:px-2 xl:pb-1.5">
        {probeLaunch ? <ProbeLaunchPanel {...probeLaunch} /> : null}
      </div>
    </div>
  );
}

/**
 * NavTab — a scrollable area (star map, then the anchored hop list) above a
 * RouteActionDock pinned to the bottom of the Nav panel, so every CTA stays in
 * thumb reach like the screens' action docks. All route mutations flow through
 * callbacks wired to gameReducer by the shell (App.tsx).
 */
export function NavTab(props: NavTabProps) {
  const { summary: summaryProp, onSaveCourse, onClearRoute, onEngageWarp, onScanSystem } = props;
  const config = resolveNavConfig(props);
  const summary = summaryProp ?? buildSummary(config.activeRoute, config.currentEnergy);
  const anchorNode = resolveStarNode(config.nodes, config.routeAnchorId);
  const anchorIsDestination = config.routeAnchorId !== config.currentLocationId;
  const needsScan = Boolean(onScanSystem) && props.isCurrentSystemScanned === false;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <NavScrollArea
        config={config}
        summary={summary}
        anchorNode={anchorNode}
        anchorIsDestination={anchorIsDestination}
        routeError={props.routeError}
        isCurrentSystemScanned={props.isCurrentSystemScanned}
        piratedEdgeIds={props.piratedEdgeIds}
        nodeTags={props.nodeTags}
        laneIntel={props.laneIntel}
        routeSheet={props.routeSheet}
        onEngageWarp={onEngageWarp}
        onClearRoute={onClearRoute}
        onEditModeNodeTap={props.onEditModeNodeTap}
        onRemoveStopAtIndex={props.onRemoveStopAtIndex}
        probeLaunch={props.probeLaunch}
        probeMarkers={props.probeMarkers}
        activeTransit={props.activeTransit}
      />
      <RouteActionDock
        summary={summary}
        currentEnergy={config.currentEnergy}
        maxEnergy={config.maxEnergy}
        hasCourse={config.activeRoute.length > 0}
        warpAvailable={props.warpAvailable !== false}
        needsScan={needsScan}
        onScanSystem={onScanSystem}
        onSaveCourse={() => onSaveCourse?.()}
        onClearRoute={() => onClearRoute?.()}
        onEngageWarp={() => onEngageWarp?.()}
      />
    </div>
  );
}
