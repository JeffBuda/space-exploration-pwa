import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { PhaseSheet } from '@/components/layout/PhaseSheet';
import { MiningActionDock } from '@/components/screens/MiningScreen';
import { PirateLossActionDock, PirateLossScreen } from '@/components/screens/PirateLossScreen';
import { SpaceportMarketActionDock } from '@/components/screens/SpaceportMarketScreen';
import { noop } from '@/lib/noop';
import { DemoMapStage } from '../01-Screens/mapStageFixture';

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="h-dvh w-full bg-background">{children}</div>;
}

function FoldableSheet({ locked = false }: { locked?: boolean }) {
  const [minimized, setMinimized] = useState(false);
  return (
    <Frame>
      <DemoMapStage locked={locked}>
        <PhaseSheet
          title="Market"
          caption="Sol"
          locked={locked}
          minimized={minimized}
          onMinimizedChange={setMinimized}
          dock={<SpaceportMarketActionDock onLeaveMarket={noop} />}
        >
          <p className="p-4 text-body text-muted-foreground">
            Buy and sell elements at the port exchange.
          </p>
        </PhaseSheet>
      </DemoMapStage>
    </Frame>
  );
}

const meta: Meta<typeof FoldableSheet> = {
  title: '02-Core-Shell-And-Map/MapStage',
  component: FoldableSheet,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'iphone15' } },
};

export default meta;
type Story = StoryObj<typeof FoldableSheet>;

export const _01_LiveMap: Story = {
  name: '01_LiveMap',
  render: () => (
    <Frame>
      <DemoMapStage activeRoute={['proxima']} />
    </Frame>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'The Star Map is the screen. Edit Route and Inspect are an explicit toggle; the route peek under the map keeps the planned course whichever mode is on.',
      },
    },
  },
};

export const _02_InspectPeek: Story = {
  name: '02_InspectPeek',
  render: () => (
    <Frame>
      <DemoMapStage activeRoute={['proxima']} defaultMode="info" defaultInspectedId="vega" />
    </Frame>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Inspect mode: a tap reads a star’s telemetry (Frontier only on stars away from the ship) and never touches the planned route.',
      },
    },
  },
};

export const _03_SpaceportSheet: Story = {
  name: '03_SpaceportSheet',
  render: () => <FoldableSheet />,
  parameters: {
    docs: {
      description: {
        story:
          'A Spaceport sheet over the live map. The chevron or a tap on the backdrop folds it to a peek bar and hands the map back; the phase itself does not change.',
      },
    },
  },
};

export const _04_MiningLocked: Story = {
  name: '04_MiningLocked',
  render: () => (
    <Frame>
      <DemoMapStage locked>
        <PhaseSheet
          title="Mining Sol b"
          caption="Sol"
          locked
          lockLabel="Mining"
          dock={<MiningActionDock canAccelerate onAccelerate={noop} onTakeOff={noop} />}
        >
          <p className="p-4 text-body text-muted-foreground">Extraction cycle in progress.</p>
        </PhaseSheet>
      </DemoMapStage>
    </Frame>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'A locked loop sheet: no minimize and no backdrop dismissal. On a phone the map beneath is inert with Edit Route disabled; on the desktop deck it stays live beside the sheet (see Desktop Map Interactivity).',
      },
    },
  },
};

export const _05_PirateLossLocked: Story = {
  name: '05_PirateLossLocked',
  render: () => (
    <Frame>
      <DemoMapStage locked>
        <PhaseSheet
          title="Pirate Ambush"
          locked
          lockLabel="Ambushed"
          dock={<PirateLossActionDock onContinueTransit={noop} />}
        >
          <PirateLossScreen
            stolenCargo={[{ symbol: 'Fe', name: 'Iron', quantity: 3 }]}
            hasEmptyHold={false}
          />
        </PhaseSheet>
      </DemoMapStage>
    </Frame>
  ),
};
