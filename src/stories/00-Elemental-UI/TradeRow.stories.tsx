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
  askVsAveragePct: 24,
  cheap: true,
  onSelect: noop,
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
          '**TradeRow**: the standard market line — one tap target (>= 56 px) with abbreviation, name, hold, ★ New and Contract flags, ask, bid and price vs average. Tapping it opens the trade sheet. Composed from StatusBadge and ActionButton.',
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
      <TradeRow
        {...BASE}
        name="Gold"
        abbreviation="Au"
        rarity="epic"
        bid={410}
        ask={702}
        isNew
        askVsAveragePct={48}
        cheap={false}
      />
      <TradeRow {...BASE} owned={0} neededForContract />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'A cheap ask, an epic ★ New element with a pricier ask, and a row an accepted contract still needs.',
      },
    },
  },
};

export const _03_StressRow: Story = {
  name: '03_StressRow',
  render: () => (
    <div className="flex flex-col gap-1.5 p-4">
      <TradeRow
        {...BASE}
        name="Einsteinium"
        abbreviation="Es"
        rarity="legendary"
        owned={999999}
        bid={765432}
        ask={1234567}
        isNew
        neededForContract
        askVsAveragePct={128}
        cheap={false}
      />
      <TradeRow
        {...BASE}
        name="Molybdenum"
        abbreviation="Mo"
        rarity="rare"
        owned={123456789}
        bid={null}
        ask={987654321}
        askVsAveragePct={null}
      />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9; BT-7 stress story): seven-digit prices, six- and nine-digit holdings, both row flags at once. The ask/bid column must stay fully inside the row and clear of the name column.',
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
        askVsAveragePct={null}
      />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story: 'A good the port only sells: no bid, and no price-vs-average chip.',
      },
    },
  },
};
