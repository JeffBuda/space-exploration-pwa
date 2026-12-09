import { useCallback, useState } from 'react';
import { RouteTab } from '@/components/drawer/RouteTab';
import { RouteActionDock } from '@/components/drawer/RouteActionDock';
import { StarMapCanvas } from '@/components/map/StarMapCanvas';
import { buildRouteHops, getStarName } from '@/lib/starmap';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import type { MapNodeTag } from '@/lib/mapNodeTags';
import type { ProbeLaunchView, ProbeMarkerView } from '@/lib/probeView';
import type {
  ActiveTransitVisual,
  StarNode,
  RouteEdge,
  RouteSummary,
  MapInteractionMode,
} from '@/engine/mapTypes';

interface NavTabProps {
  nodes?: Record<string, StarNode>;
  edges?: RouteEdge[];
  /** Lanes the player knows are pirated; drawn red-dashed on the map. */
  piratedEdgeIds?: readonly string[];
  /** Per-star map tags (★ Codex target, PORT, unscanned). */
  nodeTags?: Readonly<Record<string, MapNodeTag>>;
  currentLocationId?: string;
  activeRoute?: string[];
  currentEnergy?: number;
  maxEnergy?: number;
  summary?: RouteSummary;
  routeError?: string | null;
  onEditModeNodeTap?: (nodeId: string) => void;
  onClearRoute?: () => void;
  onRemoveStopAtIndex?: (idx: number) => void;
  onEngageWarp?: () => void;
  /** False when the current system has not been scanned yet (shows the Scan System CTA). */
  isCurrentSystemScanned?: boolean;
  onScanSystem?: () => void;
  /** Launch Probe control (hidden when omitted) and the in-flight probe markers. */
  probeLaunch?: ProbeLaunchView;
  probeMarkers?: readonly ProbeMarkerView[];
  /** Ship mid-lane (IN_TRANSIT / PIRATE_ENCOUNTER), or null/omitted when parked. */
  activeTransit?: ActiveTransitVisual | null;
}

interface NavTabConfig {
  nodes: Record<string, StarNode>;
  edges: RouteEdge[];
  currentLocationId: string;
  activeRoute: string[];
  currentEnergy: number;
  maxEnergy: number;
}

function resolveNavConfig(props: NavTabProps): NavTabConfig {
  const currentLocationId = props.currentLocationId ?? 'sol';
  return {
    nodes: props.nodes ?? {},
    edges: props.edges ?? [],
    currentLocationId,
    activeRoute: props.activeRoute ?? [],
    currentEnergy: props.currentEnergy ?? 100,
    maxEnergy: props.maxEnergy ?? 100,
  };
}

function buildSummary(route: string[], currentEnergy: number): RouteSummary {
  const hops = buildRouteHops(route);
  const legs = hops.map((h, i) => ({
    legIndex: i,
    fromNodeId: h.fromId,
    toNodeId: h.toId,
    toNodeName: getStarName(h.toId),
    distanceLY: h.distanceLY,
    energyCost: h.energyCost,
    durationSeconds: h.travelSeconds,
  }));
  const totalEnergyCost = hops.reduce((s, h) => s + h.energyCost, 0);
  const totalDurationSeconds = hops.reduce((s, h) => s + h.travelSeconds, 0);
  const totalDistanceLY = hops.reduce((s, h) => s + h.distanceLY, 0);
  const canAfford = totalEnergyCost <= currentEnergy;
  return {
    legs,
    totalDistanceLY,
    totalEnergyCost,
    totalDurationSeconds,
    canAfford,
    energyShortfall: Math.max(0, totalEnergyCost - currentEnergy),
  };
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

function resolveCurrentNode(nodes: Record<string, StarNode>, currentLocationId: string): StarNode {
  return (
    nodes[currentLocationId] ?? {
      id: currentLocationId,
      name: getStarName(currentLocationId),
      x: 0,
      y: 0,
      isDiscovered: true,
      hasSpaceport: false,
      isFrontier: false,
      safety: 'Safe',
      bodyCount: 0,
      resourceHints: [],
    }
  );
}

interface NavScrollAreaProps {
  config: NavTabConfig;
  summary: RouteSummary;
  currentNode: StarNode;
  routeError?: string | null;
  isCurrentSystemScanned?: boolean;
  onEditModeNodeTap?: (nodeId: string) => void;
  onRemoveStopAtIndex?: (idx: number) => void;
  probeLaunch?: ProbeLaunchView;
  probeMarkers?: readonly ProbeMarkerView[];
  activeTransit?: ActiveTransitVisual | null;
  piratedEdgeIds?: readonly string[];
  nodeTags?: Readonly<Record<string, MapNodeTag>>;
}

/** Scrollable upper region of the Nav tab: star map canvas, then the route planner. */
function NavScrollArea({
  config,
  summary,
  currentNode,
  routeError,
  isCurrentSystemScanned,
  onEditModeNodeTap,
  onRemoveStopAtIndex,
  probeLaunch,
  probeMarkers,
  activeTransit,
  piratedEdgeIds,
  nodeTags,
}: NavScrollAreaProps) {
  const [mode, setMode] = useState<MapInteractionMode>('edit_route');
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
          currentLocationId={config.currentLocationId}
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
      {routeError ? <RouteErrorBanner>{routeError}</RouteErrorBanner> : null}
      <RouteTab
        currentNode={currentNode}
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
  const { summary: summaryProp, onClearRoute, onEngageWarp, onScanSystem } = props;
  const config = resolveNavConfig(props);
  const summary = summaryProp ?? buildSummary(config.activeRoute, config.currentEnergy);
  const currentNode = resolveCurrentNode(config.nodes, config.currentLocationId);
  const needsScan = Boolean(onScanSystem) && props.isCurrentSystemScanned === false;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <NavScrollArea
        config={config}
        summary={summary}
        currentNode={currentNode}
        routeError={props.routeError}
        isCurrentSystemScanned={props.isCurrentSystemScanned}
        piratedEdgeIds={props.piratedEdgeIds}
        nodeTags={props.nodeTags}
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
        needsScan={needsScan}
        onScanSystem={onScanSystem}
        onClearRoute={() => onClearRoute?.()}
        onEngageWarp={() => onEngageWarp?.()}
      />
    </div>
  );
}
