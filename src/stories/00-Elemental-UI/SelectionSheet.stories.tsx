import type { Meta, StoryObj } from '@storybook/react';
import { userEvent, within } from 'storybook/test';
import { FactList } from '@/components/elements/FactList';
import { SelectionSheet } from '@/components/elements/SelectionSheet';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { noop } from '@/lib/noop';

const FACTS = [
  { label: 'Status', value: 'Discovered' },
  { label: 'Spaceport', value: 'Active Port' },
  { label: 'Bodies', value: '5' },
];

function Details() {
  return (
    <>
      <FactList facts={FACTS} ariaLabel="Vega facts" />
      <p className="text-xs text-muted-foreground">2 deliveries due at this star.</p>
    </>
  );
}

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
          '**SelectionSheet**: what a tapped place on a map offers. Its title and chips, the ONE primary button that commits to it, and, expanded, its details. A non-modal bottom sheet (the map behind it stays live) that opens at its peek and expands by its handle or a drag up; a drag down folds it, then closes it. On desktop the same content floats as a `card`: no handle, details always showing. Give it a `key` per target so a new target opens at its peek.',
      },
    },
  },
  args: {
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
    children: <Details />,
  },
  decorators: [
    (Story) => (
      <div className="relative h-[480px] overflow-hidden bg-space">
        <div className="absolute inset-x-0 bottom-0">
          <Story />
        </div>
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof SelectionSheet>;

export const _01_Peek: Story = { name: '01_Peek' };

export const _02_Expanded: Story = {
  name: '02_Expanded',
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /Show details/ }));
  },
};

export const _03_NoActionWithNote: Story = {
  name: '03_NoActionWithNote',
  args: {
    action: undefined,
    note: 'No direct charted hyperlane from Sol to Vega. Tap a system connected to Sol.',
  },
};

export const _04_NoDetailsNoHandle: Story = {
  name: '04_NoDetailsNoHandle',
  args: { children: undefined },
};

export const _05_DesktopCard: Story = {
  name: '05_DesktopCard',
  args: { placement: 'card', action: undefined },
  decorators: [
    (Story) => (
      <div className="max-w-sm p-4">
        <Story />
      </div>
    ),
  ],
};

export const _06_LongBadgeList: Story = {
  name: '06_LongBadgeList',
  args: {
    title: 'Proxima Centauri Prime',
    badges: (
      <>
        <StatusBadge tone="caution" compact>
          Frontier
        </StatusBadge>
        <StatusBadge tone="action" compact>
          You are here
        </StatusBadge>
        <StatusBadge tone="success" compact>
          On course
        </StatusBadge>
      </>
    ),
  },
};
