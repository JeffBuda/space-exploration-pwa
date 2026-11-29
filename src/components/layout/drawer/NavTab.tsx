import { useState, useCallback } from 'react';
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
  onEngageWarp?: () => void;
  onClearRoute?: () => void;
  onRemoveStopAtIndex?: (idx: number) => void;
  onCloseInspectedNode?: () => void;
  onTriggerFrontierScan?: (id: string) => void;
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
    activeRoute: props.activeRoute ?? [currentLocationId],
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

function MapOverlay({
  nodes,
  edges,
  currentLocationId,
  activeRoute,
  onClose,
}: {
  nodes: Record<string, StarNode>;
  edges: RouteEdge[];
  currentLocationId: string;
  activeRoute: string[];
  onClose: () => void;
}) {
  const [mode, setMode] = useState<MapInteractionMode>('edit_route');
  const [inspected, setInspected] = useState<string | null>(null);
  const handleEditTap = useCallback((_id: string) => setInspected(null), []);
  const handleInfoTap = useCallback((id: string) => setInspected(id), []);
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
      safety: 'Safe' as const,
      bodyCount: 0,
      resourceHints: [],
    }
  );
}

/**
 * NavTab — route itinerary and CTA plus a full-screen StarMapCanvas overlay.
 * Reuses the RouteTab elemental pattern for the itinerary / peek card.
 */
export function NavTab(props: NavTabProps) {
  const { nodes, edges, currentLocationId, activeRoute, currentEnergy, maxEnergy } =
    resolveNavConfig(props);
  const { onEngageWarp, onClearRoute, onRemoveStopAtIndex, onTriggerFrontierScan } = props;

  const [mapOpen, setMapOpen] = useState(false);
  const [mode, setMode] = useState<MapInteractionMode>('edit_route');
  const [inspected, setInspected] = useState<StarNode | null>(null);

  const summary = buildSummary(activeRoute, currentEnergy);
  const currentNode = resolveCurrentNode(nodes, currentLocationId);

  const handleRemove = useCallback(
    (idx: number) => onRemoveStopAtIndex?.(idx),
    [onRemoveStopAtIndex]
  );
  const handleClear = useCallback(() => onClearRoute?.(), [onClearRoute]);
  const handleEngage = useCallback(() => onEngageWarp?.(), [onEngageWarp]);

  return (
    <div className="space-y-2">
      <ActionButton
        variant="outline"
        className="w-full justify-center"
        onClick={() => setMapOpen(true)}
      >
        <Map className="mr-2 h-4 w-4" /> Open Star Map
      </ActionButton>
      <RouteTab
        currentNode={currentNode}
        summary={summary}
        currentEnergy={currentEnergy}
        maxEnergy={maxEnergy}
        mode={mode}
        inspectedNode={inspected}
        routeError={null}
        onRemoveStopAtIndex={handleRemove}
        onClearRoute={handleClear}
        onEngageWarp={handleEngage}
        onCloseInspectedNode={() => setInspected(null)}
        onTriggerFrontierScan={onTriggerFrontierScan}
      />
      {mapOpen && (
        <MapOverlay
          nodes={nodes}
          edges={edges}
          currentLocationId={currentLocationId}
          activeRoute={activeRoute}
          onClose={() => setMapOpen(false)}
        />
      )}
    </div>
  );
}
