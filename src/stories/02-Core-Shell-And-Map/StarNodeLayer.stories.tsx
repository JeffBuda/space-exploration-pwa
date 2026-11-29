import type { Meta, StoryObj } from '@storybook/react';
import { StarNodeLayer } from '@/components/map/StarNodeLayer';
import type { StarNode } from '@/engine/mapTypes';

const meta: Meta<typeof StarNodeLayer> = {
  title: '02-Core-Shell-And-Map/StarNodeLayer',
  component: StarNodeLayer,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof StarNodeLayer>;

const NODES: StarNode[] = [
  {
    id: 'sol',
    name: 'Sol',
    x: 20,
    y: 14,
    isDiscovered: true,
    hasSpaceport: true,
    isFrontier: false,
    safety: 'Safe',
    bodyCount: 8,
    resourceHints: ['H', 'He', 'C'],
  },
  {
    id: 'proxima',
    name: 'Proxima Centauri',
    x: 9,
    y: 10,
    isDiscovered: true,
    hasSpaceport: true,
    isFrontier: false,
    safety: 'Safe',
    bodyCount: 3,
    resourceHints: ['H', 'Fe'],
  },
  {
    id: 'kepler',
    name: 'Kepler-186',
    x: 30,
    y: 7,
    isDiscovered: false,
    hasSpaceport: false,
    isFrontier: true,
    safety: 'Unsafe',
    bodyCount: 6,
    resourceHints: ['He', 'O'],
  },
];

/** Renders StarNodeLayer inside a fixed SVG viewport. */
function NodeLayerDemo({ showLabels = true }: { showLabels?: boolean }) {
  return (
    <div className="flex h-72 w-full items-center justify-center bg-background">
      <svg width="360" height="280" role="img" aria-label="Star node layer demo">
        <StarNodeLayer
          nodes={NODES}
          currentLocationId="sol"
          activeRoute={['sol', 'proxima']}
          inspectedNodeId="proxima"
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
