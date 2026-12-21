import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { PillGroup } from '@/components/elements/InputControls';
import { Stepper } from '@/components/elements/Stepper';
import { StarMapCanvas } from '@/components/map/StarMapCanvas';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import {
  computeRouteSummary,
  deriveActiveTransitVisual,
  routeAnchorId,
} from '@/engine/routeEngine';
import { getDirectNeighborIds } from '@/engine/starMapDiscovery';
import { buildKnownMapView, planEditModeTap } from '@/lib/knownMap';
import { run } from './explorationScenarios';

/**
 * Live transit marker, split edge and stationary-vs-moving ship indicators, driven by the
 * real engine: ENGAGE_WARP builds the hop and `deriveActiveTransitVisual` turns its
 * remaining/total seconds into the marker position, exactly as the Star Map does.
 */
const INITIAL: GameState = {
  ...createInitialGameState('storybook-sector-2026'),
  gamePhase: 'STAR_SYSTEM_HUB',
};
const DESTINATION = getDirectNeighborIds('sol', INITIAL.universeEdges)[0];
const PLOTTED: GameState = run(INITIAL, ...planEditModeTap(INITIAL, DESTINATION).actions);

/** Sol → neighbour hop underway at the given progress (0–100). */
function stateAtProgress(percent: number): GameState {
  const { nodes, edges } = buildKnownMapView(PLOTTED);
  const leg = computeRouteSummary(nodes, edges, 'sol', PLOTTED.activeRoute, PLOTTED.currentEnergy)
    .legs[0];
  const warping = run(PLOTTED, {
    type: 'ENGAGE_WARP',
    payload: { firstLegEnergyCost: leg.energyCost, firstLegSeconds: leg.durationSeconds },
  });
  const hop = warping.activeHop;
  if (!hop) return warping;
  const total = hop.totalSeconds ?? hop.remainingSeconds;
  return { ...warping, activeHop: { ...hop, remainingSeconds: total * (1 - percent / 100) } };
}

interface TransitDemoProps {
  /** Hop progress 0–100; null renders the parked (stationary) ship. */
  percent: number | null;
  scrubber?: boolean;
}

const PRESETS = [
  { value: 'parked', label: 'Parked' },
  { value: '0', label: '0%' },
  { value: '50', label: '50%' },
  { value: '80', label: '80%' },
];

function TransitDemo({ percent, scrubber = false }: TransitDemoProps) {
  const [preset, setPreset] = useState(percent === null ? 'parked' : String(percent));
  const [live, setLive] = useState(percent ?? 0);
  const value = scrubber ? preset : percent === null ? 'parked' : String(percent);
  const progress = value === 'parked' ? null : scrubber && value === 'live' ? live : Number(value);
  const state = progress === null ? PLOTTED : stateAtProgress(progress);
  const { nodes, edges } = buildKnownMapView(state);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      {scrubber ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-2">
          <PillGroup
            value={preset}
            onChange={setPreset}
            options={[...PRESETS, { value: 'live', label: 'Scrub' }]}
          />
          <Stepper
            value={live}
            min={0}
            max={100}
            label="Progress %"
            disabled={preset !== 'live'}
            onChange={setLive}
          />
        </div>
      ) : null}
      <StarMapCanvas
        nodes={nodes}
        edges={edges}
        currentLocationId={state.currentLocationId}
        routeAnchorId={routeAnchorId(state)}
        activeRoute={[...state.activeRoute]}
        mode="edit_route"
        inspectedNodeId={null}
        activeTransit={deriveActiveTransitVisual(state)}
        onModeChange={() => {}}
        onEditModeNodeTap={() => {}}
        onInfoModeNodeTap={() => {}}
      />
    </div>
  );
}

const meta: Meta<typeof TransitDemo> = {
  title: '02-Core-Shell-And-Map/StarMapTransit',
  component: TransitDemo,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'iphone15' } },
};

export default meta;
type Story = StoryObj<typeof TransitDemo>;

export const _01_Parked: Story = {
  name: '01_ParkedStationaryIndicator',
  args: { percent: null },
  parameters: {
    docs: {
      description: {
        story:
          'Parked in Sol (hub, spaceport, orbit, landed): a pulsing emerald halo and docked ring on the current star, no directional arrow.',
      },
    },
  },
};

export const _02_Departing: Story = { name: '02_Transit0Percent', args: { percent: 0 } };
export const _03_Midpoint: Story = { name: '03_Transit50Percent', args: { percent: 50 } };
export const _04_NearArrival: Story = { name: '04_Transit80Percent', args: { percent: 80 } };

export const _05_Scrubber: Story = {
  name: '05_LiveProgressScrubber',
  args: { percent: 50, scrubber: true },
  parameters: {
    docs: {
      description: {
        story:
          'Pick Parked / 0% / 50% / 80%, or choose Scrub and step the percentage: the chevron, % readout, solid-vs-dashed lane split and the Departed ring on Sol all follow.',
      },
    },
  },
};
