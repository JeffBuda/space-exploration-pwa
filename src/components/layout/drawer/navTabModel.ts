import { buildRouteHops, getStarName } from '@/lib/starmap';
import type { RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';

export interface NavTabConfigProps {
  nodes?: Record<string, StarNode>;
  edges?: RouteEdge[];
  currentLocationId?: string;
  activeRoute?: string[];
  currentEnergy?: number;
  maxEnergy?: number;
}

export interface NavTabConfig {
  nodes: Record<string, StarNode>;
  edges: RouteEdge[];
  currentLocationId: string;
  activeRoute: string[];
  currentEnergy: number;
  maxEnergy: number;
}

export function resolveNavConfig(props: NavTabConfigProps): NavTabConfig {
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

export function buildSummary(route: string[], currentEnergy: number): RouteSummary {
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

export function resolveCurrentNode(
  nodes: Record<string, StarNode>,
  currentLocationId: string
): StarNode {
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
