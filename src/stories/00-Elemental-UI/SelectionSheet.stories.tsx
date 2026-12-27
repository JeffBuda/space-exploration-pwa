import type { Meta, StoryObj } from '@storybook/react';
import { userEvent, within } from 'storybook/test';
import { SelectionSheet, type SelectionSheetProps } from '@/components/elements/SelectionSheet';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { FactList } from '@/components/elements/FactList';
import { noop } from '@/lib/noop';

const meta: Meta<typeof SelectionSheet> = {
  title: '00-Elemental-UI/SelectionSheet',
  component: SelectionSheet,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**SelectionSheet**: what the player picked on the map and the one button that commits it. A non-modal bottom sheet: the peek shows the title, chips and the primary action; the handle (tap or drag) adds the details. On desktop it is a floating card with no handle. Tap selects; the button commits.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof SelectionSheet>;

const FACTS = (
  <FactList
    ariaLabel="Vega"
    facts={[
      { label: 'Status', value: 'Discovered' },
      { label: 'Spaceport', value: 'Active Port' },
      { label: 'Bodies', value: '5' },
    ]}
  />
);

const BASE: SelectionSheetProps = {
  title: 'Vega',
  subtitle: 'Star system · Discovered',
  badges: (
    <StatusBadge tone="caution" compact>
      Frontier
    </StatusBadge>
  ),
  action: {
    label: 'Chart course',
    ariaLabel: 'Chart course to Vega',
    icon: 'route',
    onPress: noop,
  },
  onClose: noop,
  children: FACTS,
};

function Stage({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative h-[480px] bg-space">
      <div className="absolute inset-x-0 bottom-0">{children}</div>
    </div>
  );
}

export const _01_Peek: Story = {
  name: '01_Peek',
  render: () => (
    <Stage>
      <SelectionSheet {...BASE} />
    </Stage>
  ),
};

export const _02_Expanded: Story = {
  name: '02_Expanded',
  render: () => (
    <Stage>
      <SelectionSheet {...BASE} />
    </Stage>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Show details' }));
  },
};

export const _03_NoActionWithNote: Story = {
  name: '03_NoActionWithNote',
  render: () => (
    <Stage>
      <SelectionSheet
        {...BASE}
        action={undefined}
        note="No direct charted hyperlane from Sol to Vega. Tap a system connected to Sol."
      />
    </Stage>
  ),
};

export const _04_LongBadgeList: Story = {
  name: '04_LongBadgeList',
  render: () => (
    <Stage>
      <SelectionSheet
        {...BASE}
        title="Proxima Centauri Outpost"
        badges={
          <>
            <StatusBadge tone="caution" compact>
              Frontier
            </StatusBadge>
            <StatusBadge tone="action" compact>
              You are here
            </StatusBadge>
            <StatusBadge tone="neutral" compact>
              On course
            </StatusBadge>
            <StatusBadge tone="neutral" compact>
              Destination
            </StatusBadge>
          </>
        }
      />
    </Stage>
  ),
};

export const _05_NoDetails: Story = {
  name: '05_NoDetails',
  render: () => (
    <Stage>
      <SelectionSheet {...BASE}>{null}</SelectionSheet>
    </Stage>
  ),
};

export const _06_DesktopCard: Story = {
  name: '06_DesktopCard',
  render: () => (
    <div className="relative h-[360px] bg-space p-2">
      <div className="absolute bottom-2 left-2 w-[min(26rem,calc(100%-1rem))]">
        <SelectionSheet {...BASE} placement="card" />
      </div>
    </div>
  ),
};
