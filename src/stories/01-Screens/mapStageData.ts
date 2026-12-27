import type { RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';
import type { RouteSheetView } from '@/lib/routeSheetView';
import type { HubDockActionsProps } from '@/components/map/HubDockActions';
import type { DueDeliveries } from '@/lib/contractView';
import type { SelectionDescriber } from '@/lib/selectionSheetView';
import { noop } from '@/lib/noop';

const node = (id: string, name: string, x: number, y: number, over: Partial<StarNode> = {}) => ({
  id,
  name,
  x,
  y,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  bodyCount: 3,
  ...over,
});

export const STAGE_NODES: Record<string, StarNode> = {
  sol: node('sol', 'Sol', 0, 0, { hasSpaceport: true }),
  proxima: node('proxima', 'Proxima', 8, -4, { hasSpaceport: true }),
  rigel: node('rigel', 'Rigel', -7, -6),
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

/** The hub dock's actions with nothing due; spread `dueDeliveries` in. */
export const STAGE_HUB_DOCK: HubDockActionsProps = { onOpenSpaceport: noop };

/** What a pick offers in stories: Chart course on a star, Scan on a body; no game behind it. */
export const describeStageSelection: SelectionDescriber = (selection, { preview }) => {
  const star = STAGE_NODES[selection.systemId];
  const isBody = selection.kind === 'body';
  return {
    id: isBody ? `body:${selection.bodyId}` : `system:${selection.systemId}`,
    title: isBody ? 'Earth' : star.name,
    subtitle: isBody ? 'Planet' : 'Star system · Discovered',
    badges: isBody
      ? [{ label: 'Unscanned', tone: 'neutral' }]
      : star.isFrontier
        ? [{ label: 'Frontier', tone: 'caution' }]
        : [],
    ...(preview
      ? {}
      : {
          action: isBody
            ? { label: 'Scan Earth', icon: 'scan', onPress: noop }
            : {
                label: 'Chart course',
                ariaLabel: `Chart course to ${star.name}`,
                icon: 'route',
                onPress: noop,
              },
        }),
    details: isBody
      ? { kind: 'body', scanned: false, elements: [] }
      : {
          kind: 'system',
          facts: [
            { label: 'Status', value: 'Discovered' },
            { label: 'Spaceport', value: star.hasSpaceport ? 'Active Port' : 'None' },
            { label: 'Bodies', value: String(star.bodyCount) },
          ],
          badges: [],
        },
  };
};

/** Two contracts that can be handed in where the ship is: the dock's "Deliver 2" cue. */
export const STAGE_DUE_DELIVERIES: DueDeliveries = {
  count: 2,
  payoutCredits: 340,
  onDeliver: noop,
};
