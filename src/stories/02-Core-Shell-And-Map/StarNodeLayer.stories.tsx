import type { Meta, StoryObj } from '@storybook/react';
import { StarNodeLayer } from '@/components/map/StarNodeLayer';
import type { StarNode } from '@/engine/mapTypes';
import { generateUniverseFromSeed } from '@/engine/universeGenerator';
import { getDirectNeighborIds } from '@/engine/starMapDiscovery';

// Generated sector: Sol plus its first two 1-hop neighbors.
const UNIVERSE = generateUniverseFromSeed('storybook-nodes-2026');
const EDGES = UNIVERSE.universeEdges;

function buildChain(length: number): string[] {
  const chain = ['sol'];
  while (chain.length < length) {
    const last = chain[chain.length - 1];
    const next = getDirectNeighborIds(last, EDGES).find((id) => !chain.includes(id));
    if (!next) break;
    chain.push(next);
  }
  return chain;
}

const CHAIN = buildChain(3);
const NODES: StarNode[] = CHAIN.map((id) => UNIVERSE.universeNodes[id]).filter(
  (node): node is StarNode => node !== undefined
);

const meta: Meta<typeof StarNodeLayer> = {
  title: '02-Core-Shell-And-Map/StarNodeLayer',
  component: StarNodeLayer,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof StarNodeLayer>;

/** Renders StarNodeLayer inside a fixed SVG viewport. */
function NodeLayerDemo({ showLabels = true }: { showLabels?: boolean }) {
  return (
    <div className="flex h-72 w-full items-center justify-center bg-background">
      <svg width="360" height="280" role="img" aria-label="Star node layer demo">
        <StarNodeLayer
          nodes={NODES}
          currentLocationId="sol"
          activeRoute={[CHAIN[0], CHAIN[1]]}
          inspectedNodeId={CHAIN[1]}
          showLabels={showLabels}
          hitSlopSize={44}
          onNodeTap={() => {}}
          transitMarkerActive={false}
        />
      </svg>
    </div>
  );
}

export const Default: Story = {
  render: () => <NodeLayerDemo />,
};

export const WithoutLabels: Story = {
  render: () => <NodeLayerDemo showLabels={false} />,
};
