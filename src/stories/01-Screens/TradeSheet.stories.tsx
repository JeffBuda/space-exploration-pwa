import type { Meta, StoryObj } from '@storybook/react';
import { TradeSheet } from '@/components/game/TradeSheet';
import type { MarketRow } from '@/lib/marketRows';
import { noop } from '@/lib/noop';
import { ADV_LARGE_COUNT, ADV_LARGE_CREDITS, ADV_LARGE_PRICE } from '@/stories/adversarialContent';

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
  id: 'probe-recon',
  tierId: 'recon',
  name: 'Recon Probe',
  abbreviation: 'RCN',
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
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**TradeSheet**: the bottom sheet that trades one market row. Buy / Sell toggle, a quantity stepper with Max, what the trade leaves you with, and one plain CTA. It clamps to what credits cover or the hold holds, so it can never overspend.',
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

export const AdversarialContent: Story = {
  args: {
    row: {
      ...GOLD,
      name: 'Einsteinium',
      symbol: 'Es',
      abbreviation: 'Es',
      rarity: 'legendary',
      ask: ADV_LARGE_PRICE,
      bid: 123456,
      owned: ADV_LARGE_COUNT,
      askVsAveragePct: 128,
    },
    credits: ADV_LARGE_CREDITS,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): longest element name, six/seven-digit quotes, nine-digit holdings, and nine-digit credits. The sheet stays contained: stepper, totals, and the single CTA keep their rows and the 44px floor. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};
