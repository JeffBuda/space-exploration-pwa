import type { Meta, StoryObj } from '@storybook/react';
import { RevealCard } from '@/components/elements/RevealCard';
import { ELEMENTS } from '@/lib/elements';
import { periodicPosition, rowNeighbours } from '@/lib/periodicPosition';
import { ADV_LONG_HINT } from '@/stories/adversarialContent';

function cardFor(symbol: string, found: readonly number[], hint: string | null) {
  const element = ELEMENTS.find((e) => e.symbol === symbol) ?? ELEMENTS[0];
  return {
    element,
    ...periodicPosition(element.atomicNumber),
    discoveredCount: found.length,
    totalCount: 118,
    neighbours: rowNeighbours(element.atomicNumber).map((e) => ({
      symbol: e.symbol,
      atomicNumber: e.atomicNumber,
      discovered: found.includes(e.atomicNumber),
    })),
    hint,
  };
}

const meta: Meta<typeof RevealCard> = {
  title: '00-Elemental-UI/RevealCard',
  component: RevealCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**RevealCard**: the body of the first-discovery moment. A rarity-tinted tile (pulsing only under `motion-safe`), the name, period and group (f-block elements have no group), the Codex counter, the neighbours in its row, and an optional next-hint line. It sits inside a `ModalSheet` with `variant="takeover"`.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof RevealCard>;

export const _01_CommonElement: Story = {
  name: '01_CommonElement',
  render: () => (
    <div className="p-4">
      <RevealCard {...cardFor('Fe', [1, 25, 26], 'Next hint: Co at Compton · 4 EN')} />
    </div>
  ),
};

export const _02_LegendaryNoHint: Story = {
  name: '02_LegendaryNoHint',
  render: () => (
    <div className="p-4">
      <RevealCard {...cardFor('Au', [1, 79], null)} />
    </div>
  ),
};

export const _03_FBlock: Story = {
  name: '03_FBlock',
  render: () => (
    <div className="p-4">
      <RevealCard {...cardFor('Ce', [1, 58], null)} />
    </div>
  ),
};

export const _04_AdversarialContent: Story = {
  name: '04_AdversarialContent',
  render: () => (
    <div className="p-4">
      <RevealCard
        {...cardFor(
          'Es',
          Array.from({ length: 117 }, (_, i) => i + 1),
          ADV_LONG_HINT
        )}
      />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): longest element name (Einsteinium), near-complete Codex counter (117/118), and the longest realistic hint line. The hint wraps under the card without covering the counter or neighbours. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};
