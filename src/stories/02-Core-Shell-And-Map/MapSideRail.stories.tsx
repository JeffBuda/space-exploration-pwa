import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { MapSideRail, type MapSideRailProps } from '@/components/map/MapSideRail';
import type { MapInteractionMode } from '@/engine/mapTypes';
import { noop } from '@/lib/noop';

const meta: Meta<typeof MapSideRail> = {
  title: '02-Core-Shell-And-Map/MapSideRail',
  component: MapSideRail,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The phone map’s controls: a single 44px column at the map’s right edge. Edit, View and the ship button stack at the top; the zoom slider takes all the height under them, widest view at the bottom and closest at the top. Desktop keeps its top bar of zoom buttons.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof MapSideRail>;

function RailDemo({
  initialScale = 1,
  ...props
}: Partial<MapSideRailProps> & { initialScale?: number }) {
  const [mode, setMode] = useState<MapInteractionMode>('edit_route');
  const [scale, setScale] = useState(initialScale);
  return (
    <div className="flex h-[480px] bg-space">
      <div className="w-24 flex-1" />
      <MapSideRail
        mode={mode}
        onModeChange={setMode}
        shipFocusStep="recenter"
        onFocusShip={noop}
        scale={scale}
        onZoomTo={setScale}
        {...props}
      />
    </div>
  );
}

export const _01_Default: Story = { name: '01_Default', render: () => <RailDemo /> };

export const _02_ZoomedIn: Story = {
  name: '02_ZoomedIn',
  render: () => <RailDemo initialScale={8} />,
};

export const _03_LockedBySheet: Story = {
  name: '03_LockedBySheet',
  render: () => <RailDemo locked />,
};

export const _04_ReadOnly: Story = {
  name: '04_ReadOnly',
  render: () => <RailDemo mode={undefined} onModeChange={undefined} shipFocusStep="locked" />,
};
