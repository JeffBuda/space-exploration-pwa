import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { StarMapCanvas } from '@/components/map/StarMapCanvas';
import { RouteTab } from '@/components/drawer/RouteTab';
import { useStarMap } from '@/hooks/useStarMap';
import { computeRouteSummary } from '@/engine/routeEngine';
import { GAME_CONSTANTS } from '@/engine/constants';
import { generateUniverseFromSeed, getAdjacentNodeIds } from '@/engine/universeGenerator';
import type { ActiveTransitVisual, MapInteractionMode } from '@/engine/mapTypes';

// The demo sector is generated once from a fixed seed, exactly like a real run.
const UNIVERSE = generateUniverseFromSeed('storybook-sector-2026');
const NODES = UNIVERSE.universeNodes;
const EDGES = UNIVERSE.universeEdges;

/** Build a contiguous chain of node ids (sol → neighbor → neighbor …). */
function buildChain(length: number): string[] {
  const chain = ['sol'];
  while (chain.length < length) {
    const last = chain[chain.length - 1];
    const next = getAdjacentNodeIds(last, EDGES).find((id) => !chain.includes(id));
    if (!next) break;
    chain.push(next);
  }
  return chain;
}

const CHAIN_TWO = buildChain(3); // sol + 2 hops
const CHAIN_THREE = buildChain(4); // sol + 3 hops
const nameOf = (id: string): string => NODES[id]?.name ?? id;

interface StarMapDemoProps {
  initialRoute?: readonly string[];
  initialEnergy?: number;
  initialCredits?: number;
  initialPhase?: 'idle' | 'in-transit' | 'arrived';
  initialAmbush?: boolean;
  mode?: MapInteractionMode;
  inspectedNodeId?: string | null;
  activeTransit?: ActiveTransitVisual | null;
}

/**
 * Self-contained Star Map demo: drives the interactive canvas with a generated
 * universe and renders the RouteTab planner (including the frontier "Chart
 * Sector Edge" affordance) beneath it.
 */
function StarMapDemo({
  initialRoute = ['sol'],
  initialEnergy = 100,
  initialCredits = 100,
  initialPhase = 'idle',
  initialAmbush = false,
  mode: initialMode = 'edit_route',
  inspectedNodeId: initialInspected = null,
  activeTransit = null,
}: StarMapDemoProps) {
  const controller = useStarMap({
    initialRoute,
    initialEnergy,
    initialCredits,
    initialPhase,
    initialAmbush,
    initialNodes: NODES,
    initialEdges: EDGES,
  });
  const [mode, setMode] = useState<MapInteractionMode>(initialMode);
  const [inspectedId, setInspectedId] = useState<string | null>(initialInspected);

  const originId = controller.route[0] ?? controller.currentSystem;
  const currentNode = controller.nodes[originId];
  const summary = computeRouteSummary(
    controller.nodes,
    controller.edges,
    originId,
    controller.route.slice(1),
    controller.energy
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <StarMapCanvas
        nodes={controller.nodes}
        edges={[...controller.edges]}
        currentLocationId={controller.currentSystem}
        activeRoute={controller.route}
        mode={mode}
        inspectedNodeId={inspectedId}
        activeTransit={activeTransit}
        onModeChange={setMode}
        onEditModeNodeTap={controller.plotStar}
        onInfoModeNodeTap={setInspectedId}
      />
      <div className="max-h-[65vh] shrink-0 overflow-y-auto rounded-t-xl border bg-card shadow-lg">
        <RouteTab
          currentNode={currentNode}
          summary={summary}
          currentEnergy={controller.energy}
          maxEnergy={GAME_CONSTANTS.MAX_ENERGY}
          mode={mode}
          inspectedNode={inspectedId ? controller.nodes[inspectedId] : null}
          routeError={null}
          isScanningFrontier={false}
          frontierScanRemainingSeconds={GAME_CONSTANTS.FRONTIER_SCAN_DURATION_SECONDS / 60}
          onRemoveStopAtIndex={(index) => controller.removeStopAt(index)}
          onClearRoute={controller.clearRoute}
          onEngageWarp={controller.engage}
          onCloseInspectedNode={() => setInspectedId(null)}
          onTriggerFrontierScan={controller.triggerFrontierScan}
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
    viewport: { defaultViewport: 'iphone14' },
  },
};

export default meta;
type Story = StoryObj<typeof StarMapDemo>;

export const _01_SolIdleDefault: Story = {
  name: '01_SolIdleDefault',
  args: {
    initialRoute: ['sol'],
    initialEnergy: 100,
    initialCredits: 100,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Starting in Sol with adjacent charted systems visible. Sol is active (green), adjacent nodes reachable. No route plotted. 44×44px minimum touch hitboxes on every node.',
      },
    },
  },
};

export const _02_SingleHopSelected: Story = {
  name: '02_SingleHopSelected',
  args: {
    initialRoute: [CHAIN_TWO[0], CHAIN_TWO[1]],
    initialEnergy: 100,
    initialCredits: 100,
    mode: 'edit_route',
  },
  parameters: {
    docs: {
      description: {
        story: `Single hop selected: Sol → ${nameOf(
          CHAIN_TWO[1]
        )}. RouteTab shows energy cost and travel time. Tap the neighbor again to sever, tap another reachable star to extend.`,
      },
    },
  },
};

export const _03_MultiHopItinerary: Story = {
  name: '03_MultiHopItinerary',
  args: {
    initialRoute: CHAIN_TWO,
    initialEnergy: 100,
    initialCredits: 100,
    mode: 'edit_route',
  },
  parameters: {
    docs: {
      description: {
        story: `Multi-hop contiguous route: Sol → ${nameOf(
          CHAIN_TWO[1]
        )} → ${nameOf(CHAIN_TWO[2])}. Route lines animate along active edges. Tap an intermediate node to sever the tail, tap another reachable star to extend.`,
      },
    },
  },
};

export const _04_SystemInfoMode_ReadOnlyPeekAndFrontierScan: Story = {
  name: '04_SystemInfoMode_ReadOnlyPeekAndFrontierScan',
  args: {
    initialRoute: CHAIN_TWO,
    initialEnergy: 100,
    initialCredits: 100,
    mode: 'info',
    // The first neighbor is a charted frontier system → Chart Sector Edge is available.
    inspectedNodeId: CHAIN_TWO[1],
  },
  parameters: {
    docs: {
      description: {
        story: `Info mode (read-only): tapping ${nameOf(
          CHAIN_TWO[1]
        )} opens the System Telemetry peek card. Because it is a frontier system, the "Chart Sector Edge (5 EN · 2m)" button is enabled — tapping it deducts 5 EN and reveals the next procedural systems.`,
      },
    },
  },
};

export const _05_InTransitWithCancelNearestNode: Story = {
  name: '05_InTransitWithCancelNearestNode',
  args: {
    initialRoute: CHAIN_THREE,
    initialEnergy: 100,
    initialCredits: 100,
    initialPhase: 'in-transit',
    mode: 'edit_route',
    // Live fractional transit visual: ship interpolating along the Sol → neighbor edge.
    activeTransit: { fromNodeId: 'sol', toNodeId: CHAIN_THREE[1], progressRatio: 0.35 },
  },
  parameters: {
    docs: {
      description: {
        story: `In transit: active warp for Sol → ${nameOf(CHAIN_THREE[1])} → ${nameOf(
          CHAIN_THREE[2]
        )}. The glowing TransitMarker interpolates along the Sol→${nameOf(
          CHAIN_THREE[1]
        )} hyperlane (progressRatio 0.35). RouteTab shows the hop progress bar, Cancel Hop, and the live Exponential Time-Skip Clicker (-1s initial tap, scaling via Math.pow(1.35, comboTier)).`,
      },
    },
  },
};

export const _06_PirateAmbushEncounter: Story = {
  name: '06_PirateAmbushEncounter',
  args: {
    initialRoute: CHAIN_THREE,
    initialEnergy: 100,
    initialCredits: 100,
    initialPhase: 'arrived',
    initialAmbush: true,
  },
  parameters: {
    docs: {
      description: {
        story: `Arriving at frontier system ${nameOf(
          CHAIN_THREE[2]
        )} triggers a pirate ambush! Evasion uses the cadence-scaling clicker mechanic — tap faster to build the probability gauge, then attempt evasion. A failed ambush loses a random cargo slot.`,
      },
    },
  },
};
