import type { RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';
import type { RouteSheetView } from '@/lib/routeSheetView';
import type { HubDockActionsProps } from '@/components/map/HubDockActions';
import type { DueDeliveries } from '@/lib/contractView';
import type { CelestialBody } from '@/lib/game';
import { noop } from '@/lib/noop';

const node = (id: string, name: string, x: number, y: number, over: Partial<StarNode> = {}) => ({
  id,
  name,
  x,
  y,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe' as const,
  bodyCount: 3,
  resourceHints: ['Fe', 'He'],
  ...over,
});

export const STAGE_NODES: Record<string, StarNode> = {
  sol: node('sol', 'Sol', 0, 0, { hasSpaceport: true }),
  proxima: node('proxima', 'Proxima', 8, -4, { hasSpaceport: true }),
  rigel: node('rigel', 'Rigel', -7, -6, { safety: 'Unsafe' }),
  vega: node('vega', 'Vega', 5, 9, { isFrontier: true }),
};

const edge = (a: string, b: string, distanceLY: number, hasPirates = false): RouteEdge => ({
  id: `${a}-${b}`,
  sourceId: a,
  targetId: b,
  distanceLY,
  hasPirates,
});

export const STAGE_EDGES: RouteEdge[] = [
  edge('sol', 'proxima', 9),
  edge('sol', 'rigel', 9, true),
  edge('sol', 'vega', 10),
];

export const STAGE_COURSE: RouteSummary = {
  legs: [
    {
      legIndex: 0,
      fromNodeId: 'sol',
      toNodeId: 'proxima',
      toNodeName: 'Proxima',
      distanceLY: 9,
      energyCost: 9,
      durationSeconds: 270,
    },
  ],
  totalDistanceLY: 9,
  totalEnergyCost: 9,
  totalDurationSeconds: 270,
  canAfford: true,
  energyShortfall: 0,
};

export const STAGE_NO_COURSE: RouteSummary = {
  legs: [],
  totalDistanceLY: 0,
  totalEnergyCost: 0,
  totalDurationSeconds: 0,
  canAfford: true,
  energyShortfall: 0,
};

export const STAGE_ROUTE_SHEET: RouteSheetView = {
  destination: 'Proxima',
  hops: 1,
  energyCost: 9,
  duration: '4m 30s',
  arriveWith: 77,
  safety: { tone: 'success', label: '✓ Safe lanes' },
  stakes: null,
  warpAvailable: true,
  blockedReason: null,
};

export const STAGE_BODY: CelestialBody = {
  id: 'sol-earth',
  name: 'Earth',
  type: 'planet',
  scanned: false,
  safety: 'safe',
  preScanHints: ['Fe', 'He'],
  minableElements: [],
  parentBodyId: null,
};

/** The hub dock's actions with nothing picked or due; spread `selectedBody` or `dueDeliveries` in. */
export const STAGE_HUB_DOCK: HubDockActionsProps = {
  onGoToBody: noop,
  onClearSelection: noop,
  onOpenSpaceport: noop,
};

/** Two contracts that can be handed in where the ship is: the dock's "Deliver 2" cue. */
export const STAGE_DUE_DELIVERIES: DueDeliveries = {
  count: 2,
  payoutCredits: 340,
  onDeliver: noop,
};
