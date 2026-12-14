import { useState } from 'react';
import { RouteTab, UnscannedSystemNote } from '@/components/drawer/RouteTab';
import { RouteActionDock } from '@/components/drawer/RouteActionDock';
import { NavChartPanel } from './NavChartPanel';
import type { RouteNodeAnnotation, RouteTotalsAnnotation } from '@/components/map/StarNodeLayer';
import { PillGroup } from '@/components/elements/InputControls';
import { buildRouteHops, getStarName } from '@/lib/starmap';
import { formatDuration } from '@/lib/game';
import type { ProbeMarkerView } from '@/lib/probeView';
import type {
  ActiveTransitVisual,
  StarNode,
  RouteEdge,
  RouteSummary,
  MapInteractionMode,
} from '@/engine/mapTypes';

/** Nav sub-tabs: the full-height star chart, or the anchored hop list. */
export type NavSubTab = 'chart' | 'route';

interface NavTabProps {
  nodes?: Record<string, StarNode>;
  edges?: RouteEdge[];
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
  /** Controlled sub-tab (the shell keeps the choice across drawer reopen). */
  subTab?: NavSubTab;
  onSubTabChange?: (subTab: NavSubTab) => void;
  /** Ship mid-lane (IN_TRANSIT / PIRATE_ENCOUNTER), or null/omitted when parked. */
  activeTransit?: ActiveTransitVisual | null;
  /** In-flight probe markers drawn on the chart. */
  probeMarkers?: readonly ProbeMarkerView[];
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

/** Cumulative energy per route node (red once past what the ship can currently pay). */
function buildRouteAnnotations(
  summary: RouteSummary,
  currentEnergy: number
): {
  annotations: Record<string, RouteNodeAnnotation>;
  totals: RouteTotalsAnnotation | null;
} {
  const annotations: Record<string, RouteNodeAnnotation> = {};
  let cumulative = 0;
  for (const leg of summary.legs) {
    cumulative += leg.energyCost;
    annotations[leg.toNodeId] = {
      cumulativeEnergy: cumulative,
      unaffordable: cumulative > currentEnergy,
    };
  }
  const totals =
    summary.legs.length === 0
      ? null
      : {
          nodeId: summary.legs[summary.legs.length - 1].toNodeId,
          label: `${summary.totalEnergyCost} EN · ${formatDuration(summary.totalDurationSeconds)}`,
        };
  return { annotations, totals };
}

function RouteErrorBanner({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="status"
      className="rounded-lg border border-[hsl(var(--color-danger-border))] bg-[hsl(var(--color-danger-bg))] px-3 py-2 text-xs text-[hsl(var(--color-danger))]"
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

const SUB_TAB_OPTIONS: readonly { value: NavSubTab; label: string }[] = [
  { value: 'chart', label: 'Chart' },
  { value: 'route', label: 'Route' },
];

/**
 * NavTab — Chart / Route sub-tabs above a RouteActionDock pinned to the bottom
 * of the Nav panel, so every CTA stays in thumb reach like the screens' action
 * docks. All route mutations flow through callbacks wired to gameReducer by
 * the shell (App.tsx).
 */
export function NavTab(props: NavTabProps) {
  const { summary: summaryProp, onClearRoute, onEngageWarp, onScanSystem } = props;
  const config = resolveNavConfig(props);
  const summary = summaryProp ?? buildSummary(config.activeRoute, config.currentEnergy);
  const currentNode = resolveCurrentNode(config.nodes, config.currentLocationId);
  const needsScan = Boolean(onScanSystem) && props.isCurrentSystemScanned === false;
  const { annotations, totals } = buildRouteAnnotations(summary, config.currentEnergy);

  const [internalSubTab, setInternalSubTab] = useState<NavSubTab>('chart');
  const subTab = props.subTab ?? internalSubTab;
  const setSubTab = props.onSubTabChange ?? setInternalSubTab;
  const [mode, setMode] = useState<MapInteractionMode>('edit_route');
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const inspectedNode = inspectedId ? (config.nodes[inspectedId] ?? null) : null;

  const handleEditModeNodeTap = (id: string) => {
    props.onEditModeNodeTap?.(id);
    setInspectedId(null);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-col gap-2 px-4 pt-3 xl:px-2 xl:pt-2">
        {props.routeError ? <RouteErrorBanner>{props.routeError}</RouteErrorBanner> : null}
        {props.isCurrentSystemScanned === false ? (
          <UnscannedSystemNote systemName={currentNode.name} />
        ) : null}
        <PillGroup
          ariaLabel="Nav panel"
          value={subTab}
          onChange={(v) => {
            if (v === 'chart' || v === 'route') setSubTab(v);
          }}
          options={[...SUB_TAB_OPTIONS]}
          className="flex w-full gap-1"
          itemClassName="flex-1"
        />
      </div>
      {subTab === 'chart' ? (
        <NavChartPanel
          nodes={config.nodes}
          edges={config.edges}
          currentLocationId={config.currentLocationId}
          activeRoute={config.activeRoute}
          annotations={annotations}
          totals={totals}
          mode={mode}
          onModeChange={setMode}
          inspectedNode={inspectedNode}
          onCloseInspectedNode={() => setInspectedId(null)}
          onEditModeNodeTap={handleEditModeNodeTap}
          onInfoModeNodeTap={setInspectedId}
          probeMarkers={props.probeMarkers}
          activeTransit={props.activeTransit}
        />
      ) : (
        <div
          data-testid="nav-scroll-area"
          className="scrollbar-visible min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          <RouteTab
            currentNode={currentNode}
            summary={summary}
            onRemoveStopAtIndex={(idx) => {
              props.onRemoveStopAtIndex?.(idx);
              setInspectedId(null);
            }}
          />
        </div>
      )}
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
