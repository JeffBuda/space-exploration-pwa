import type { Meta, StoryObj } from '@storybook/react';
import { TradeRow, type TradeRowProps } from '@/components/elements/TradeRow';
import { noop } from '@/lib/noop';

const BASE: TradeRowProps = {
  name: 'Iron',
  abbreviation: 'Fe',
  rarity: 'common',
  bid: 30,
  ask: 52,
  owned: 12,
  buyQuantity: 1,
  sellQuantity: 1,
  canBuy: true,
  canSell: true,
  onBuy: noop,
  onSell: noop,
};

const meta: Meta<typeof TradeRow> = {
  title: '00-Elemental-UI/TradeRow',
  component: TradeRow,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**TradeRow**: the standard market line — abbreviation, name, rarity, bid, ask, Buy and Sell in one row. Composed from StatusBadge and ActionButton; wraps under the name on narrow screens.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof TradeRow>;

export const _01_RowStates: Story = {
  name: '01_RowStates',
  render: () => (
    <div className="flex flex-col gap-1.5 p-4">
      <TradeRow {...BASE} />
      <TradeRow {...BASE} name="Gold" abbreviation="Au" rarity="epic" bid={410} ask={702} />
      <TradeRow {...BASE} owned={0} canSell={false} />
      <TradeRow {...BASE} canBuy={false} buyQuantity={10} sellQuantity={10} />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Rarity tones, nothing held (Sell disabled) and an unaffordable quantity (Buy disabled).',
      },
    },
  },
};

export const _02_ProbeRow: Story = {
  name: '02_ProbeRow',
  render: () => (
    <div className="p-4">
      <TradeRow
        {...BASE}
        name="Recon Probe"
        abbreviation="RCN"
        rarity="probe"
        bid={null}
        ask={45}
        owned={2}
        canSell={false}
      />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story: 'A good the port only sells: no bid, so Sell stays disabled.',
      },
    },
  },
};
