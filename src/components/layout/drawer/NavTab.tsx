import { useCallback, useState } from 'react';
import { RouteTab } from '@/components/drawer/RouteTab';
import { StarMapCanvas } from '@/components/map/StarMapCanvas';
import { ActionButton } from '@/components/elements/ActionButton';
import { Map } from 'lucide-react';
import { buildRouteHops, getStarName } from '@/lib/starmap';
import type { StarNode, RouteEdge, RouteSummary, MapInteractionMode } from '@/engine/mapTypes';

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
  onSaveRouteSlot?: (slotId: string) => void;
  onLoadRouteSlot?: (slotId: string) => void;
}

const DEFAULT_SLOT_ID = 'slot-1';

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
    <div className="rounded-lg border border-[hsl(var(--color-danger-border))] bg-[hsl(var(--color-danger-bg))] px-3 py-2 text-xs text-[hsl(var(--color-danger))]">
      {children}
    </div>
  );
}

function NavSlotBar({
  hasRoute,
  onSave,
  onLoad,
}: {
  hasRoute: boolean;
  onSave: () => void;
  onLoad: () => void;
}) {
  return (
    <div className="flex gap-2">
      {hasRoute && (
        <ActionButton variant="outline" size="sm" onClick={onSave} className="flex-1">
          Save Route
        </ActionButton>
      )}
      <ActionButton variant="outline" size="sm" onClick={onLoad} className="flex-1">
        Load Route
      </ActionButton>
    </div>
  );
}

function MapOverlay({
  nodes,
  edges,
  currentLocationId,
  activeRoute,
  onClose,
  onEditModeNodeTap,
  onInspectNode,
}: {
  nodes: Record<string, StarNode>;
  edges: RouteEdge[];
  currentLocationId: string;
  activeRoute: string[];
  onClose: () => void;
  onEditModeNodeTap: (id: string) => void;
  /** Info-mode tap: lets the parent open the System Telemetry panel for the node. */
  onInspectNode: (id: string) => void;
}) {
  const [mode, setMode] = useState<MapInteractionMode>('edit_route');
  const [inspected, setInspected] = useState<string | null>(null);
  const handleEditTap = useCallback(
    (id: string) => {
      onEditModeNodeTap(id);
    },
    [onEditModeNodeTap]
  );
  const handleInfoTap = useCallback(
    (id: string) => {
      setInspected(id);
      onInspectNode(id);
    },
    [onInspectNode]
  );
  return (
    <div className="z-70 fixed inset-0 flex flex-col bg-background">
      <div className="flex items-center justify-between border-b border-border p-2">
        <span className="text-xs font-bold uppercase text-muted-foreground">Star Map</span>
        <ActionButton variant="outline" size="sm" onClick={onClose}>
          Close
        </ActionButton>
      </div>
      <div className="flex-1">
        <StarMapCanvas
          nodes={nodes}
          edges={edges}
          currentLocationId={currentLocationId}
          activeRoute={activeRoute}
          mode={mode}
          inspectedNodeId={inspected}
          onModeChange={setMode}
          onEditModeNodeTap={handleEditTap}
          onInfoModeNodeTap={handleInfoTap}
        />
      </div>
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

/**
 * NavTab — route itinerary and CTA plus a full-screen StarMapCanvas overlay,
 * rendered inside the PersistentBottomDrawer's Nav tab. All route mutations
 * flow through callbacks wired to gameReducer by the shell (App.tsx).
 */
export function NavTab(props: NavTabProps) {
  const {
    summary: summaryProp,
    routeError,
    onEditModeNodeTap,
    onClearRoute,
    onRemoveStopAtIndex,
    onEngageWarp,
    isCurrentSystemScanned,
    onScanSystem,
    onSaveRouteSlot,
    onLoadRouteSlot,
  } = props;
  const config = resolveNavConfig(props);
  const [mapOpen, setMapOpen] = useState(false);
  const [mode] = useState<MapInteractionMode>('edit_route');
  const [inspected, setInspected] = useState<StarNode | null>(null);

  const summary = summaryProp ?? buildSummary(config.activeRoute, config.currentEnergy);
  const currentNode = resolveCurrentNode(config.nodes, config.currentLocationId);

  return (
    <div className="space-y-2">
      {routeError && <RouteErrorBanner>{routeError}</RouteErrorBanner>}
      <NavSlotBar
        hasRoute={config.activeRoute.length > 0}
        onSave={() => onSaveRouteSlot?.(DEFAULT_SLOT_ID)}
        onLoad={() => onLoadRouteSlot?.(DEFAULT_SLOT_ID)}
      />
      <RouteTab
        currentNode={currentNode}
        summary={summary}
        currentEnergy={config.currentEnergy}
        maxEnergy={config.maxEnergy}
        mode={mode}
        inspectedNode={inspected}
        routeError={null}
        onRemoveStopAtIndex={(idx) => {
          onRemoveStopAtIndex?.(idx);
          setInspected(null);
        }}
        onClearRoute={() => {
          onClearRoute?.();
          setInspected(null);
        }}
        onEngageWarp={() => {
          onEngageWarp?.();
          setMapOpen(false);
        }}
        onCloseInspectedNode={() => setInspected(null)}
        isCurrentSystemScanned={isCurrentSystemScanned}
        onScanSystem={onScanSystem}
      />
      <ActionButton
        variant="outline"
        className="w-full justify-center"
        onClick={() => setMapOpen(true)}
      >
        <Map className="mr-2 h-4 w-4" /> Open Star Map
      </ActionButton>
      {mapOpen && (
        <MapOverlay
          nodes={config.nodes}
          edges={config.edges}
          currentLocationId={config.currentLocationId}
          activeRoute={config.activeRoute}
          onClose={() => setMapOpen(false)}
          onEditModeNodeTap={(id) => {
            onEditModeNodeTap?.(id);
          }}
          onInspectNode={(id) => setInspected(config.nodes[id] ?? null)}
        />
      )}
    </div>
  );
}
