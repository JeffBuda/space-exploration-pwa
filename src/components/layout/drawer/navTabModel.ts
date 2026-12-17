import { buildRouteHops, getStarName } from '@/lib/starmap';
import type { RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';

/** The parts of the Nav tab: the whole tab on the desktop deck, or one phone sub-tab. */
export type NavSection = 'all' | 'map' | 'route' | 'probe';

/** Whether a section shows one of the parts; 'all' shows every part. */
export function showsNavPart(section: NavSection, part: Exclude<NavSection, 'all'>): boolean {
  return section === 'all' || section === part;
}

export interface NavTabConfigProps {
  nodes?: Record<string, StarNode>;
  edges?: RouteEdge[];
  currentLocationId?: string;
  /** Where the saved course starts; defaults to `currentLocationId` when parked. */
  routeAnchorId?: string;
  activeRoute?: string[];
  currentEnergy?: number;
  maxEnergy?: number;
}

export interface NavTabConfig {
  nodes: Record<string, StarNode>;
  edges: RouteEdge[];
  currentLocationId: string;
  routeAnchorId: string;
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
    routeAnchorId: props.routeAnchorId ?? currentLocationId,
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

export function resolveStarNode(nodes: Record<string, StarNode>, nodeId: string): StarNode {
  return (
    nodes[nodeId] ?? {
      id: nodeId,
      name: getStarName(nodeId),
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
