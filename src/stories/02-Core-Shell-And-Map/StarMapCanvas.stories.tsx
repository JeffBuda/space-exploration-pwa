import { useReducer, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { MapStage } from '@/components/map/MapStage';
import { buildSelectionSheet } from '@/app/selectionSheet';
import { useMapSelection } from '@/hooks/useMapSelection';
import type { MapSelection } from '@/lib/mapSelection';
import type { SelectionDescriber } from '@/lib/selectionSheetView';
import { RouteActionDock } from '@/components/map/RouteActionDock';
import { buildMapStageData } from '@/app/mapStageView';
import { computeRouteSummary, routeAnchorId } from '@/engine/routeEngine';
import { GAME_CONSTANTS } from '@/engine/constants';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { getDirectNeighborIds } from '@/engine/starMapDiscovery';
import type { ActiveTransitVisual } from '@/engine/mapTypes';
import { buildKnownMapView, planEditModeTap } from '@/lib/knownMap';
import { canEngageWarp } from '@/engine/actionRules';
import {
  arriveOutward,
  exploreOutward,
  hopTo,
  newlyKnownIds,
  nextOutwardSystem,
  plotPathTo,
  run,
} from './explorationScenarios';
import { gameReducer } from '@/game/gameReducer';
import { autopylotFollowsShip, autopylotHudView } from '@/lib/autopylotHud';

/**
 * Storybook drives the REAL engine: `createInitialGameState` generates the sector
 * with `generateUniverseFromSeed`, the map renders `getKnownUniverseSubgraph`
 * (via `buildKnownMapView`), and scanning calls `revealAdjacentOnSystemScan`
 * through the `SCAN_CURRENT_SYSTEM` reducer action — exactly like the app.
 */
const SEED = 'storybook-sector-2026';
const INITIAL: GameState = { ...createInitialGameState(SEED), gamePhase: 'STAR_SYSTEM_HUB' };

const nameOf = (id: string): string => INITIAL.universeNodes[id]?.name ?? id;

const SOL_NEIGHBORS = getDirectNeighborIds('sol', INITIAL.universeEdges);
const FIRST_HOP = SOL_NEIGHBORS[0];
const SECOND_NEIGHBOR = SOL_NEIGHBORS[1] ?? FIRST_HOP;

/** A system two hops from Sol, reachable through `FIRST_HOP` once it is charted. */
const AFTER_SCAN_OF_FIRST: GameState = run(INITIAL, {
  type: 'CHART_FRONTIER_EDGE',
  payload: { frontierNodeId: FIRST_HOP },
});
const SECOND_RING = getDirectNeighborIds(FIRST_HOP, INITIAL.universeEdges).find(
  (id) => id !== 'sol' && !SOL_NEIGHBORS.includes(id)
);

const ARRIVED_UNSCANNED: GameState = hopTo(INITIAL, FIRST_HOP);
const ARRIVED_AND_SCANNED: GameState = run(ARRIVED_UNSCANNED, { type: 'SCAN_CURRENT_SYSTEM' });
const SINGLE_HOP: GameState = run(INITIAL, ...planEditModeTap(INITIAL, FIRST_HOP).actions);
/** Sol → FIRST_HOP → SECOND_RING: Hop 2 is tapped from the end of Hop 1, never from Sol. */
const MULTI_HOP: GameState = SECOND_RING
  ? plotPathTo(AFTER_SCAN_OF_FIRST, SECOND_RING)
  : SINGLE_HOP;

/** Explored corridor: 3 systems hopped to and scanned in one direction out of Sol. */
const CORRIDOR: GameState = exploreOutward(INITIAL, 3);
const CORRIDOR_RETURN: GameState = plotPathTo(CORRIDOR, 'sol');

/** Edge-of-the-known-universe sequence: arrive → scan → plot → arrive again. */
const EDGE_ARRIVED: GameState = arriveOutward(CORRIDOR);
const EDGE_SCANNED: GameState = run(EDGE_ARRIVED, { type: 'SCAN_CURRENT_SYSTEM' });
const EDGE_NEW_IDS = newlyKnownIds(EDGE_ARRIVED, EDGE_SCANNED);
const EDGE_TARGET = EDGE_NEW_IDS[0] ?? nextOutwardSystem(EDGE_SCANNED) ?? 'sol';
const EDGE_PLOTTED: GameState = run(
  EDGE_SCANNED,
  ...planEditModeTap(EDGE_SCANNED, EDGE_TARGET).actions
);
const EDGE_NEXT_ARRIVED: GameState = hopTo(EDGE_SCANNED, EDGE_TARGET);

/** Sol's first lane, marked as one the player learned is pirated. */
const KNOWN_PIRATE_LANE: GameState = {
  ...INITIAL,
  knownPirateEdgeIds: INITIAL.universeEdges
    .flatMap((edge) => (edge.sourceId === 'sol' || edge.targetId === 'sol' ? [edge.id] : []))
    .slice(0, 1),
};

/** An AutoPylot script active or paused at Sol, so the HUD row shows and the camera follows. */
const withAutoPylot = (mode: 'ACTIVE' | 'PAUSED'): GameState => ({
  ...INITIAL,
  pybot: {
    ...INITIAL.pybot,
    mode,
    scriptId: 'starter-survey',
    scriptName: 'System Scout',
    source: 'def main():\n    return None\n',
    lastVerifiedSnapshot: 'def main():\n    return None\n',
  },
});

const AUTOPYLOT_ACTIVE: GameState = withAutoPylot('ACTIVE');
const AUTOPYLOT_PAUSED: GameState = withAutoPylot('PAUSED');

interface StarMapDemoProps {
  start?: GameState;
  /** A star already picked, so its selection sheet is open. */
  selected?: MapSelection | null;
  activeTransit?: ActiveTransitVisual | null;
}

/** Engine-backed reducer for the demo: hops complete instantly when engaged. */
function demoReducer(state: GameState, action: GameAction): GameState {
  if (action.type !== 'ENGAGE_WARP') return gameReducer(state, action);
  const hopped = gameReducer(state, action);
  return hopped.activeHop
    ? gameReducer(hopped, {
        type: 'TICK',
        payload: { deltaMs: 0, deltaSeconds: hopped.activeHop.remainingSeconds + 1 },
      })
    : hopped;
}

/**
 * Self-contained Star Map demo: the map stage renders only the known subgraph, with the route
 * peek under it and the course dock (Scan System at unscanned stars) below.
 */
function StarMapDemo({ start = INITIAL, selected = null, activeTransit = null }: StarMapDemoProps) {
  const [state, dispatch] = useReducer(demoReducer, start);
  const [routeError, setRouteError] = useState<string | null>(null);
  const selection = useMapSelection(state.gamePhase, selected);

  const { nodes, edges } = buildKnownMapView(state);
  const summary = computeRouteSummary(
    nodes,
    edges,
    routeAnchorId(state),
    state.activeRoute,
    state.currentEnergy
  );
  const firstLeg = summary.legs[0];
  const isScanned = state.scannedSystemIds.includes(state.currentLocationId);
  const chart = (id: string) => {
    const plan = planEditModeTap(state, id);
    setRouteError(plan.error);
    plan.actions.forEach((action) => dispatch(action));
  };
  const stage = buildMapStageData(state, nodes, edges, summary);
  const describeSelection: SelectionDescriber = (pick, options) =>
    buildSelectionSheet(
      {
        state,
        view: {
          dispatch,
          bodies: [],
          onEditModeNodeTap: chart,
          onScanSystem: () => dispatch({ type: 'SCAN_CURRENT_SYSTEM' }),
          isCurrentSystemScanned: isScanned,
        },
        nodes,
        badges: stage.nodeBadges ?? {},
        hub: false,
        canScan: true,
        card: false,
      },
      pick,
      options
    );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <div className="min-h-0 flex-1">
        <MapStage
          {...stage}
          activeTransit={activeTransit ?? undefined}
          selection={selection}
          describeSelection={describeSelection}
          autopylotFollowing={autopylotFollowsShip(autopylotHudView(state.pybot))}
          routeError={routeError}
          onEditModeNodeTap={chart}
          onRemoveStopAtIndex={() => dispatch({ type: 'CLEAR_ROUTE' })}
        />
      </div>
      <div className="shrink-0 border-t bg-card p-2">
        <RouteActionDock
          summary={summary}
          hasCourse={state.activeRoute.length > 0}
          warpAvailable={canEngageWarp(state.gamePhase)}
          currentEnergy={state.currentEnergy}
          maxEnergy={GAME_CONSTANTS.MAX_ENERGY}
          needsScan={!isScanned}
          onScanSystem={() => dispatch({ type: 'SCAN_CURRENT_SYSTEM' })}
          onSaveCourse={() => dispatch({ type: 'SAVE_ROUTE_SLOT' })}
          onClearRoute={() => {
            setRouteError(null);
            dispatch({ type: 'CLEAR_ROUTE' });
          }}
          onEngageWarp={() =>
            firstLeg &&
            dispatch({
              type: 'ENGAGE_WARP',
              payload: {
                firstLegEnergyCost: firstLeg.energyCost,
                firstLegSeconds: firstLeg.durationSeconds,
              },
            })
          }
        />
      </div>
    </div>
  );
}

const meta: Meta<typeof StarMapDemo> = {
  title: '02-Core-Shell-And-Map/StarMapCanvas',
  component: StarMapDemo,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
  },
};

export default meta;
type Story = StoryObj<typeof StarMapDemo>;

export const _01_SolIdleDefault: Story = {
  name: '01_SolIdleDefault',
  args: { start: INITIAL },
  parameters: {
    docs: {
      description: {
        story:
          'New-game fog of war: Sol is known AND pre-scanned, revealing only its 1–5 direct neighbors (hollow stars with a dashed amber ring-3 are known but unscanned). Everything deeper stays hidden. Every star is separated by ≥ 2.8 LY (≥ 67px) so hitboxes and labels never overlap.',
      },
    },
  },
};

export const _02_SingleHopSelected: Story = {
  name: '02_SingleHopSelected',
  args: { start: SINGLE_HOP },
  parameters: {
    docs: {
      description: {
        story: `Single hop selected: Sol → ${nameOf(
          FIRST_HOP
        )}. Energy cost and travel time scale with the hyperlane's LY distance. Engage to hop instantly in this demo.`,
      },
    },
  },
};

export const _03_MultiHopItinerary: Story = {
  name: '03_MultiHopItinerary',
  args: { start: MULTI_HOP },
  parameters: {
    docs: {
      description: {
        story: `Multi-hop route across the known subgraph only (Sol → ${nameOf(
          FIRST_HOP
        )} → ${nameOf(
          SECOND_RING ?? SECOND_NEIGHBOR
        )}). ${nameOf(FIRST_HOP)} was scanned, which charted the next system. Routes can never cross unrevealed space.`,
      },
    },
  },
};

export const _04_ArrivedAtUnscannedSystem: Story = {
  name: '04_ArrivedAtUnscannedSystem',
  args: { start: ARRIVED_UNSCANNED },
  parameters: {
    docs: {
      description: {
        story: `Arrived at ${nameOf(
          FIRST_HOP
        )}: only the arrived system became known — its outgoing neighbors stay hidden under fog of war. Tap "Scan System (5 EN)" in the drawer to reveal its 1–5 outgoing routes live.`,
      },
    },
  },
};

export const _05_ScannedSystemRevealsNeighbors: Story = {
  name: '05_ScannedSystemRevealsNeighbors',
  args: { start: ARRIVED_AND_SCANNED },
  parameters: {
    docs: {
      description: {
        story: `After scanning ${nameOf(
          FIRST_HOP
        )}: it is marked scanned (solid node, no Scan prompt) and its adjacent systems plus hyperlanes are revealed. Backtrack along known lanes or hop onward and scan again.`,
      },
    },
  },
};

export const _06_StarSelected: Story = {
  name: '06_StarSelected',
  args: { start: INITIAL, selected: { kind: 'system', systemId: FIRST_HOP } },
  parameters: {
    docs: {
      description: {
        story: `Tap selects, a button commits: tapping ${nameOf(
          FIRST_HOP
        )} opens its selection sheet at the bottom of the map with Chart course. The route stays untouched until the button is pressed.`,
      },
    },
  },
};

export const _07_InTransitMarker: Story = {
  name: '07_InTransitMarker',
  args: {
    start: SINGLE_HOP,
    activeTransit: { fromNodeId: 'sol', toNodeId: FIRST_HOP, progressRatio: 0.35 },
  },
  parameters: {
    docs: {
      description: {
        story: `In transit: the TransitMarker interpolates along the Sol→${nameOf(
          FIRST_HOP
        )} hyperlane (progressRatio 0.35), drawn to the same LY length that drives duration and energy.`,
      },
    },
  },
};

const CONTROLS =
  'The map is fully interactive: drag to pan at any zoom (the pan stops 160px past the outermost system), pinch or use +/- to zoom, and tap a star to plot a route.';

export const _08_ExploredCorridor: Story = {
  name: '08_ExploredCorridor',
  args: { start: CORRIDOR },
  parameters: {
    docs: {
      description: {
        story: `A veteran run: the pilot hopped Sol → … → ${nameOf(
          CORRIDOR.currentLocationId
        )} and scanned every stop (solid stars, no Scan prompt). Dashed amber rings mark the known-but-unscanned systems left on the corridor's edges. ${CONTROLS}`,
      },
    },
  },
};

export const _09_ExploredCorridorReturnRoute: Story = {
  name: '09_ExploredCorridorReturnRoute',
  args: { start: CORRIDOR_RETURN },
  parameters: {
    docs: {
      description: {
        story: `Routing home across scanned space: tapping Sol from ${nameOf(
          CORRIDOR.currentLocationId
        )} plots a multi-hop itinerary along the charted corridor. Every hop is a known hyperlane — unrevealed systems can never be routed through.`,
      },
    },
  },
};

export const _10_EdgeOfKnownUniverse_1_Arrived: Story = {
  name: '10_Edge_1_ArrivedAtTheEdge',
  args: { start: EDGE_ARRIVED },
  parameters: {
    docs: {
      description: {
        story: `Step 1 of 4. The pilot pushes past the scanned corridor and arrives at ${nameOf(
          EDGE_ARRIVED.currentLocationId
        )}. It is known (the pulsing ship marker with a dashed amber ring) but unscanned, so nothing beyond it is visible: this is the edge of the known universe. Press "Scan System (5 EN)" in the drawer to play step 2 live.`,
      },
    },
  },
};

export const _11_EdgeOfKnownUniverse_2_Scanned: Story = {
  name: '11_Edge_2_ScanRevealsNewSystems',
  args: { start: EDGE_SCANNED },
  parameters: {
    docs: {
      description: {
        story: `Step 2 of 4. One scan (5 EN) marks ${nameOf(
          EDGE_SCANNED.currentLocationId
        )} scanned and reveals its ${EDGE_NEW_IDS.length} previously hidden neighbor${
          EDGE_NEW_IDS.length === 1 ? '' : 's'
        } (${EDGE_NEW_IDS.map(nameOf).join(', ')}) plus the hyperlanes to them. The map re-fits so the new systems come into view.`,
      },
    },
  },
};

export const _12_EdgeOfKnownUniverse_3_Plotted: Story = {
  name: '12_Edge_3_PlotRouteToNewSystem',
  args: { start: EDGE_PLOTTED },
  parameters: {
    docs: {
      description: {
        story: `Step 3 of 4. A freshly revealed system, ${nameOf(
          EDGE_TARGET
        )}, is now a legal destination: tapping it plots a one-hop route with its energy and travel time. Engage warp to hop there instantly in this demo.`,
      },
    },
  },
};

export const _13_EdgeOfKnownUniverse_4_NextEdge: Story = {
  name: '13_Edge_4_ArrivedAtNewEdge',
  args: { start: EDGE_NEXT_ARRIVED },
  parameters: {
    docs: {
      description: {
        story: `Step 4 of 4. Arrived at ${nameOf(
          EDGE_TARGET
        )}: again only this system is revealed and a new fog frontier lies beyond it. Scan again to keep pushing the map outward.`,
      },
    },
  },
};

export const _14_KnownPirateLane: Story = {
  name: '14_KnownPirateLane',
  args: { start: KNOWN_PIRATE_LANE },
  parameters: {
    docs: {
      description: {
        story:
          'A lane the player has learned is pirated (an ambush, or a probe flew it) draws red and is named "Pirated lane". Every other lane stays plain, even ones that are secretly pirated.',
      },
    },
  },
};
export const _17_AutoPylotActive: Story = {
  name: '17_AutoPylotActive',
  args: { start: AUTOPYLOT_ACTIVE },
  parameters: {
    docs: {
      description: {
        story:
          'The AutoPylot pill floats at the top of the map viewport while a script runs, with a Pause button.',
      },
    },
  },
};

export const _18_AutoPylotPaused: Story = {
  name: '18_AutoPylotPaused',
  args: { start: AUTOPYLOT_PAUSED },
  parameters: {
    docs: {
      description: {
        story:
          'AUTOPYLOT PAUSED while automation is paused; the pill button offers Resume instead of Pause.',
      },
    },
  },
};
