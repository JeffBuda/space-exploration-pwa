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
import type { AutobotPillView } from '@/lib/autobotView';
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
  /** AutoBot status pill overlay on the map, or null while no charter runs. */
  autobot?: AutobotPillView | null;
  onAutobotAction?: (control: AutobotPillView['action']['control']) => void;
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
  isCurrentSystemScanned?: boolean;
  onEditModeNodeTap?: (nodeId: string) => void;
  onRemoveStopAtIndex?: (idx: number) => void;
  probeLaunch?: ProbeLaunchView;
  probeMarkers?: readonly ProbeMarkerView[];
  activeTransit?: ActiveTransitVisual | null;
  piratedEdgeIds?: readonly string[];
  nodeTags?: Readonly<Record<string, MapNodeTag>>;
  laneIntel?: Readonly<Record<string, LaneIntelView>>;
  autobot?: AutobotPillView | null;
  onAutobotAction?: (control: AutobotPillView['action']['control']) => void;
}

/** Scrollable region of the Nav tab: star map canvas, then the route planner. */
function NavScrollArea({
  config,
  summary,
  anchorNode,
  anchorIsDestination,
  isCurrentSystemScanned,
  onEditModeNodeTap,
  onRemoveStopAtIndex,
  probeLaunch,
  probeMarkers,
  activeTransit,
  piratedEdgeIds,
  nodeTags,
  laneIntel,
  autobot,
  onAutobotAction,
}: NavScrollAreaProps) {
  const [mode, setMode] = useState<MapInteractionMode>('edit_route');
  const [lens, setLens] = useState<MapLens>('route');
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const handleEditTap = useCallback((id: string) => onEditModeNodeTap?.(id), [onEditModeNodeTap]);
  return (
    <div
      data-testid="nav-scroll-area"
      className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
    >
      {/* The map takes 55dvh of the scroll area; the summary and dock below stay
          pinned outside it, so short screens scroll the map area, never clip them. */}
      <div className="h-[55dvh] min-h-[180px] shrink-0 border-b border-border xl:h-auto xl:flex-1">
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
          autobot={autobot}
          onAutobotAction={onAutobotAction}
          onModeChange={setMode}
          onEditModeNodeTap={handleEditTap}
          onInfoModeNodeTap={setInspectedId}
        />
      </div>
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
 * NavTab — a scrollable area (star map, then the anchored hop list) between two
 * pinned strips: the route summary (RoutePeek) and any route error above, and the
 * RouteActionDock below, so the decision-critical summary and every CTA stay fully
 * visible at any viewport height instead of being cut off at the scroll edge.
 * All route mutations flow through callbacks wired to the reducer by the shell.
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
        isCurrentSystemScanned={props.isCurrentSystemScanned}
        piratedEdgeIds={props.piratedEdgeIds}
        nodeTags={props.nodeTags}
        laneIntel={props.laneIntel}
        onEditModeNodeTap={props.onEditModeNodeTap}
        onRemoveStopAtIndex={props.onRemoveStopAtIndex}
        probeLaunch={props.probeLaunch}
        probeMarkers={props.probeMarkers}
        activeTransit={props.activeTransit}
        autobot={props.autobot}
        onAutobotAction={props.onAutobotAction}
      />
      {props.routeError ? (
        <div className="shrink-0">
          <RouteErrorBanner>{props.routeError}</RouteErrorBanner>
        </div>
      ) : null}
      {props.routeSheet ? (
        <div className="shrink-0">
          <RoutePeek
            view={props.routeSheet}
            onEngageWarp={() => onEngageWarp?.()}
            onClearRoute={() => onClearRoute?.()}
          />
        </div>
      ) : null}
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
