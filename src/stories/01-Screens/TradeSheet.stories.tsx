import type { Meta, StoryObj } from '@storybook/react';
import { TradeSheet } from '@/components/game/TradeSheet';
import type { MarketRow } from '@/lib/marketRows';
import { noop } from '@/lib/noop';

const GOLD: MarketRow = {
  kind: 'element',
  id: 'Au',
  symbol: 'Au',
  atomicNumber: 79,
  name: 'Gold',
  abbreviation: 'Au',
  rarity: 'epic',
  bid: 410,
  ask: 702,
  owned: 3,
  askVsAveragePct: 48,
  bidVsAveragePct: -12,
  isNewForCodex: false,
  neededForContract: false,
};

const RECON: MarketRow = {
  kind: 'probe',
  id: 'probe-recon_mk1',
  tierId: 'recon_mk1',
  name: 'Recon Probe Mk I',
  abbreviation: 'MK1',
  rarity: 'probe',
  bid: null,
  ask: 45,
  owned: 1,
  askVsAveragePct: null,
  bidVsAveragePct: null,
  isNewForCodex: false,
  neededForContract: false,
};

const meta: Meta<typeof TradeSheet> = {
  title: '01-Screens/TradeSheet',
  component: TradeSheet,
  tags: ['autodocs'],
  parameters: {
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**TradeSheet**: the centred sheet that trades one market row. Buy / Sell toggle, a quantity stepper with Max, what the trade leaves you with, and one plain CTA. It clamps to what credits cover or the hold holds, so it can never overspend.',
      },
    },
  },
  args: { onClose: noop, onTrade: noop },
};

export default meta;
type Story = StoryObj<typeof TradeSheet>;

export const Buy: Story = { args: { row: GOLD, credits: 3415 } };

export const CannotAfford: Story = { args: { row: GOLD, credits: 100 } };

export const ProbeBuyOnly: Story = { args: { row: RECON, credits: 500 } };
